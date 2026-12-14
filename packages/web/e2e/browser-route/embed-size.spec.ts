// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, type Page, test } from "@playwright/test";
import type { MapPage } from "../pages/MapPage";
import { axeViolations } from "../support/a11y";
import { openRoute, type RouteLanguage } from "./route";

/*
 * The chrome in a small map box on a tall page, as an embed is: its height
 * caps, its short-box rules and its choice of layout follow the box the map
 * has, not the page viewport. The page is 1280 by 1200 and the
 * `<mapcairn-map>` element is given a box that is much smaller, so a rule that
 * reads the viewport would see a tall screen and leave the draw toolbar and
 * the search results taller than the box, clipped at its edge. A box under
 * 480 px wide is a bottom sheet whatever its height, so the side panel never
 * covers the end stack. Every title carries @a11y where it runs axe.
 */

const PAGE = { width: 1280, height: 1200 } as const;
const LANGUAGE: RouteLanguage = { tag: "en-XA", direction: "ltr" };
const TOOLS = ["search", "layers", "draw", "locate", "settings"] as const;
const THEMES = ["light", "dark"] as const;
/** More places than a short box can show, so the list has to cap and scroll. */
const PLACE_COUNT = 12;
/** Half a pixel, for the fractions a layout leaves. */
const SLACK = 1;

/** The height of one control, in rem. */
const CONTROL_REM = 3;

/** The boxes (width by height) where the draw toolbar leaves the end stack less than one control, so it gives way. */
const CROWDED_UNDER_DRAW = new Set(["600x300", "360x320", "400x300"]);

/** The box sizes under test, and the layout each is meant to get. */
const BOXES = [
  { width: 600, height: 300, layout: "panel" },
  { width: 320, height: 400, layout: "sheet" },
  { width: 360, height: 320, layout: "sheet" },
  { width: 400, height: 300, layout: "sheet" },
] as const;

/** Makes the page's search answer with a long list, however it is asked. */
async function answerWithManyPlaces(page: Page): Promise<void> {
  await page.addInitScript((count) => {
    const places = Array.from({ length: count }, (_, index) => ({
      id: `place-${index}`,
      label: `Place ${index + 1}`,
      secondaryLabel: "Somewhere",
      centre: { lat: index, lng: index },
    }));
    let services: object | undefined;
    Object.defineProperty(window, "sampleServices", {
      configurable: true,
      get: () => services,
      set: (value: { search: { search: unknown } }) => {
        value.search.search = async () => places;
        services = value;
      },
    });
  }, PLACE_COUNT);
}

/** Opens the element route on a tall page and gives the element its small box. */
async function openBox(
  page: Page,
  box: (typeof BOXES)[number],
  theme: (typeof THEMES)[number],
): Promise<MapPage> {
  await page.setViewportSize(PAGE);
  await page.emulateMedia({ colorScheme: theme });
  const mapPage = await openRoute(page, {
    route: "element",
    language: LANGUAGE,
    theme,
    tools: TOOLS,
  });
  await page.evaluate(({ width, height }) => {
    const element = document.querySelector<HTMLElement>("mapcairn-map");
    element?.style.setProperty("width", `${width}px`);
    element?.style.setProperty("height", `${height}px`);
  }, box);
  await expect(mapPage.chrome).toHaveAttribute("data-layout", box.layout);
  await expect
    .poll(() =>
      mapPage.chrome.evaluate((chrome) =>
        chrome.style.getPropertyValue("--chrome-height"),
      ),
    )
    .toBe(`${box.height}px`);
  return mapPage;
}

/** Where an element is, relative to the page. */
async function boxOf(locator: ReturnType<Page["locator"]>) {
  const found = await locator.boundingBox();
  if (found === null) {
    throw new Error("The element has no box.");
  }
  return found;
}

/** Expects `inner` to lie inside `outer`, which the chrome would otherwise clip. */
function expectInside(
  inner: { x: number; y: number; width: number; height: number },
  outer: { x: number; y: number; width: number; height: number },
): void {
  expect(inner.x).toBeGreaterThanOrEqual(outer.x - SLACK);
  expect(inner.y).toBeGreaterThanOrEqual(outer.y - SLACK);
  expect(inner.x + inner.width).toBeLessThanOrEqual(
    outer.x + outer.width + SLACK,
  );
  expect(inner.y + inner.height).toBeLessThanOrEqual(
    outer.y + outer.height + SLACK,
  );
}

for (const theme of THEMES) {
  for (const box of BOXES) {
    const title = `in a ${box.width} by ${box.height} box on a tall page, in the ${theme} theme`;

    test.describe(title, () => {
      test("the draw toolbar stays inside the box and keeps the primary button in view", async ({
        page,
      }) => {
        const mapPage = await openBox(page, box, theme);

        await mapPage.startDrawing();

        const chrome = await boxOf(mapPage.chrome);
        expectInside(await boxOf(mapPage.drawToolbar), chrome);
        await expect(mapPage.drawPrimary).toBeInViewport();
        expectInside(await boxOf(mapPage.drawPrimary), chrome);
      });

      test("a long list of search results stays inside the box and scrolls", async ({
        page,
      }) => {
        await answerWithManyPlaces(page);
        const mapPage = await openBox(page, box, theme);

        await mapPage.search("place");
        await expect(mapPage.searchOptions).toHaveCount(PLACE_COUNT);

        const chrome = await boxOf(mapPage.chrome);
        const panel = await boxOf(mapPage.searchPanel);
        expectInside(panel, chrome);
        expect(panel.height).toBeLessThanOrEqual(box.height / 2 + SLACK);
        expect(
          await mapPage.searchPanel.evaluate(
            (element) => element.scrollHeight > element.clientHeight,
          ),
        ).toBe(true);
      });

      test("the end stack is covered by nothing, or is inert while it is out of the way", async ({
        page,
      }) => {
        const mapPage = await openBox(page, box, theme);

        await mapPage.mapOptionsButton.click();
        await expect(mapPage.sheet).toBeVisible();

        const covered = await page.evaluate(() => {
          const stack = document.querySelector<HTMLElement>(
            '[data-chrome="end-stack"]',
          );
          if (stack === null || stack.hasAttribute("inert")) {
            return [];
          }
          const clip = stack.getBoundingClientRect();
          return [...stack.querySelectorAll<HTMLElement>("button")]
            .map((button) => ({
              name: button.getAttribute("aria-label") ?? button.textContent,
              rect: button.getBoundingClientRect(),
              button,
            }))
            .filter(({ rect }) => {
              const x = rect.x + rect.width / 2;
              const y = rect.y + rect.height / 2;
              return (
                x >= clip.x &&
                x <= clip.right &&
                y >= clip.y &&
                y <= clip.bottom
              );
            })
            .filter(({ rect, button }) => {
              const hit = document.elementFromPoint(
                rect.x + rect.width / 2,
                rect.y + rect.height / 2,
              );
              return hit === null || !button.contains(hit);
            })
            .map(({ name }) => name);
        });
        expect(covered).toEqual([]);
      });

      test("the end stack under the draw toolbar is hidden where the toolbar leaves it less than one control, and shows a whole control where not", async ({
        page,
      }) => {
        const mapPage = await openBox(page, box, theme);

        await mapPage.startDrawing();

        const stack = page.locator('[data-chrome="end-stack"]');
        if (CROWDED_UNDER_DRAW.has(`${box.width}x${box.height}`)) {
          await expect(stack).toHaveAttribute("data-crowded", "true");
          await expect(stack).toBeHidden();
          return;
        }
        await expect(stack).toHaveAttribute("data-crowded", "false");
        await expect(stack).toBeVisible();
        const control = await page.evaluate(
          (rems) =>
            Number.parseFloat(
              getComputedStyle(document.documentElement).fontSize,
            ) * rems,
          CONTROL_REM,
        );
        expect((await boxOf(stack)).height).toBeGreaterThanOrEqual(control);
      });

      test("has no accessibility violations with the draw toolbar open @a11y", async ({
        page,
      }) => {
        const mapPage = await openBox(page, box, theme);

        await mapPage.startDrawing();

        expect(await axeViolations(page)).toEqual([]);
      });
    });
  }
}

/** Short boxes just wide enough for the side panel, which scale text. */
const NARROW_SHORT_BOXES = [480, 520, 560].map((width) => ({
  width,
  height: 300,
  layout: "panel",
})) as ReadonlyArray<(typeof BOXES)[number]>;
/** The root font size the text-size setting reaches, in percent. */
const LARGE_TEXT_PERCENT = 200;

for (const theme of THEMES) {
  for (const box of NARROW_SHORT_BOXES) {
    test(`the open panel and the end stack do not overlap at ${LARGE_TEXT_PERCENT} percent text in a ${box.width} by ${box.height} box, in the ${theme} theme`, async ({
      page,
    }) => {
      const mapPage = await openBox(page, box, theme);
      await page.evaluate((percent) => {
        document.documentElement.style.fontSize = `${percent}%`;
      }, LARGE_TEXT_PERCENT);

      await mapPage.mapOptionsButton.click();
      await expect(mapPage.sheet).toBeVisible();

      const chrome = await boxOf(mapPage.chrome);
      const sheet = await boxOf(mapPage.sheet);
      const stack = await boxOf(page.getByTestId("end-stack"));
      expectInside(stack, chrome);
      expect(sheet.x + sheet.width).toBeLessThanOrEqual(stack.x + SLACK);
    });
  }
}
