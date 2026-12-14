// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { axeViolations } from "./support/a11y";
import { mockLayerProviders } from "./support/layers";
import { waitForStableLayout } from "./support/states";

/*
 * The Layers section's groups: a heading labels the layers under it, a layer
 * that is on shows its status line and one closed disclosure, and a disclaimer
 * the layers of a group share is said once.
 */

/** Phone, tablet and desktop. */
const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
] as const;

/** Layers from four groups, two of them GDACS layers that share a disclaimer. */
const LAYERS = [
  "earthquakes",
  "volcano-alerts",
  "flood-alerts",
  "cyclones",
  "imagery",
  "world-countries",
] as const;

const GDACS_DISCLAIMER = "GDACS alerts are automatic estimates";

/** The space a group heading has above and below it, and the hairline above its group. */
interface HeadingSpace {
  readonly heading: string;
  /** From the end of the previous group, or the start of the list, to the heading's row. */
  readonly above: number;
  /** From the heading's row to the first layer under it. */
  readonly below: number;
  readonly hairline: boolean;
}

/** Measures the space round each group heading in the Layers section. */
function headingSpaces(page: Page): Promise<HeadingSpace[]> {
  return page.evaluate(() => {
    const section = document.querySelector(
      "[data-testid='sheet-section-layers']",
    );
    // A group heading sits in a header inside a group that holds the list of its layers; the Order on the map heading does not.
    const headings = [
      ...(section?.querySelectorAll("h2, h3, h4, h5, h6") ?? []),
    ].filter((heading) =>
      heading.parentElement?.parentElement?.querySelector(":scope > ul"),
    );
    return headings.map((heading, index) => {
      const header = heading.parentElement as HTMLElement;
      const group = header.parentElement as HTMLElement;
      const before = group.previousElementSibling;
      const list = group.querySelector("ul") as HTMLElement;
      const aboveEdge =
        before === null
          ? (group.parentElement as HTMLElement).getBoundingClientRect().top
          : before.getBoundingClientRect().bottom;
      return {
        heading: heading.textContent ?? "",
        above: header.getBoundingClientRect().top - aboveEdge,
        below:
          list.getBoundingClientRect().top -
          header.getBoundingClientRect().bottom,
        hairline: index > 0 && getComputedStyle(group).borderTopWidth !== "0px",
      };
    });
  });
}

for (const viewport of VIEWPORTS) {
  for (const colorScheme of ["light", "dark"] as const) {
    test.describe(`the Layers groups in ${colorScheme} at ${viewport.width}px`, () => {
      test.use({ reducedMotion: "reduce" });

      test.beforeEach(async ({ page, mapPage }) => {
        await mockLayerProviders(page);
        await page.setViewportSize(viewport);
        await page.emulateMedia({ colorScheme });
        await mapPage.goto(`#layers=${LAYERS.join(",")}`);
        await mapPage.openLayers();
        await waitForStableLayout(page);
      });

      test("a heading sits nearer its own layers than the group before, under a hairline", async ({
        page,
      }) => {
        const spaces = await headingSpaces(page);
        expect(spaces.length).toBeGreaterThanOrEqual(4);
        for (const [index, space] of spaces.entries()) {
          expect(space.hairline, `${space.heading} hairline`).toBe(index > 0);
          if (index > 0) {
            expect(space.above, space.heading).toBeGreaterThan(space.below);
          }
        }
      });

      test("a group's Turn off button sits in its heading's row, not under it", async ({
        page,
      }) => {
        const rows = await page.evaluate(() => {
          const headers = [
            ...document.querySelectorAll(
              "[data-testid='sheet-section-layers'] h2, [data-testid='sheet-section-layers'] h3, [data-testid='sheet-section-layers'] h4",
            ),
          ]
            .map((heading) => heading.parentElement as HTMLElement)
            .filter(
              (header) =>
                header.parentElement?.querySelector(":scope > ul") &&
                header.querySelector("button") !== null,
            );
          return headers.map((header) => ({
            heading: header.querySelector("h2, h3, h4")?.textContent ?? "",
            headingBottom: (
              header.querySelector("h2, h3, h4") as HTMLElement
            ).getBoundingClientRect().bottom,
            buttonTop: (
              header.querySelector("button") as HTMLElement
            ).getBoundingClientRect().top,
            button: header.querySelector("button")?.textContent ?? "",
          }));
        });
        expect(rows.length).toBeGreaterThanOrEqual(2);
        for (const row of rows) {
          expect(row.button, row.heading).toMatch(/^Turn off \d+$/);
          expect(row.buttonTop, row.heading).toBeLessThan(row.headingBottom);
        }
      });

      test("a layer that is on keeps its details closed and says a shared disclaimer once", async ({
        page,
      }) => {
        await expect(
          page.locator("[data-testid^='layer-details-'][open]"),
        ).toHaveCount(0);
        await expect(
          page.locator("[data-testid^='layer-details-']").first(),
        ).toBeAttached();
        // Flood alerts and Cyclones are in one group and share a disclaimer; Volcano alerts, in another group, says it again.
        await expect(
          page.getByTestId("layer-flood-alerts").getByText(GDACS_DISCLAIMER),
        ).toHaveCount(1);
        await expect(
          page.getByTestId("layer-cyclones").getByText(GDACS_DISCLAIMER),
        ).toHaveCount(0);
        await expect(
          page.getByTestId("layer-volcano-alerts").getByText(GDACS_DISCLAIMER),
        ).toHaveCount(1);
      });

      test("fades the content under the title once it has scrolled", async ({
        page,
      }) => {
        const scroller = page.getByTestId("sheet-scroll");
        await scroller.evaluate((element) => {
          element.scrollTop = 200;
        });
        await expect(scroller).toHaveAttribute(
          "data-scroll-more",
          /above|both/,
        );
        const mask = await scroller.evaluate((element) => {
          const style = getComputedStyle(element);
          return style.maskImage || style.webkitMaskImage;
        });
        expect(mask).not.toBe("none");
      });

      test("passes axe @a11y", async ({ page }) => {
        expect(await axeViolations(page)).toEqual([]);
      });
    });
  }
}

test.describe("the more-below cue of the Layers sheet on a phone", () => {
  test.use({ reducedMotion: "reduce" });

  test("is not drawn at peek, where the sheet shows little of its content", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(VIEWPORTS[0]);
    await mapPage.goto(`#layers=${LAYERS.join(",")}`);
    await mapPage.openLayers();
    const handle = page.getByRole("button", { name: /resize/i });
    for (const _ of [0, 1]) {
      if ((await mapPage.sheet.getAttribute("data-detent")) !== "peek") {
        await handle.press("ArrowDown");
      }
    }
    await expect(mapPage.sheet).toHaveAttribute("data-detent", "peek");
    await expect(page.getByTestId("sheet-scroll")).toHaveAttribute(
      "data-scroll-more",
      "below",
    );
    await expect(page.getByTestId("sheet-more")).toBeHidden();
  });
});

/** The scroll padding a control brought into view keeps from the sheet's foot: the cue's room (32 px), the end fade's step (16 px) and a focus ring (6 px). */
const SHEET_CLEARANCE = "54px";

/** A small and a usual phone. */
const PHONES = [
  { width: 390, height: 844 },
  { width: 320, height: 568 },
] as const;

/**
 * Where the content's mask is fully faded out, from the top of the page: the
 * mask's last stop, a `calc(100% - Npx)` of the content's box, or the box's
 * foot when it names none.
 */
function fadedFrom(scroller: Element): number {
  const box = scroller.getBoundingClientRect();
  const mask = getComputedStyle(scroller).maskImage;
  const stops = [...mask.matchAll(/calc\(100% - ([\d.]+)px\)/g)];
  const last = stops.at(-1);
  const hasTransparentStopAfter = /rgba\(0, 0, 0, 0\) calc\(/.test(mask);
  if (last === undefined || !hasTransparentStopAfter) {
    return box.bottom;
  }
  return box.bottom - Number(last[1]);
}

test.describe("the Layers sheet's scroller and its more-below cue on a phone", () => {
  test.use({ reducedMotion: "reduce" });

  for (const phone of PHONES) {
    test.describe(`at ${phone.width} by ${phone.height}`, () => {
      test.beforeEach(async ({ page, mapPage }) => {
        await mockLayerProviders(page);
        await page.setViewportSize(phone);
        await mapPage.goto(`#layers=${LAYERS.join(",")}`);
        await mapPage.openLayers();
        await waitForStableLayout(page);
      });

      test("fades the content out before the cue, so the cue covers no row text, at each detent that draws it", async ({
        page,
        mapPage,
      }) => {
        const scroller = page.getByTestId("sheet-scroll");
        const cue = page.getByTestId("sheet-more");
        const handle = page.getByRole("button", { name: /resize/i });
        for (const detent of ["half", "full"] as const) {
          while ((await mapPage.sheet.getAttribute("data-detent")) !== detent) {
            await handle.press(detent === "full" ? "ArrowUp" : "ArrowDown");
            await waitForStableLayout(page);
          }
          await expect(scroller).toHaveAttribute(
            "data-scroll-more",
            /below|both/,
          );
          await expect(cue).toBeVisible();
          const cueTop = (await cue.boundingBox())?.y ?? 0;
          const faded = await scroller.evaluate(fadedFrom);
          expect(
            faded,
            `${detent}: fully faded by the cue's top`,
          ).toBeLessThanOrEqual(cueTop + 1);
        }
      });

      test("brings a control scrolled into view clear of the fade, so it and its focus ring are fully opaque", async ({
        page,
        mapPage,
      }) => {
        const handle = page.getByRole("button", { name: /resize/i });
        while ((await mapPage.sheet.getAttribute("data-detent")) !== "full") {
          await handle.press("ArrowUp");
          await waitForStableLayout(page);
        }
        const scroller = page.getByTestId("sheet-scroll");
        await scroller.evaluate((element) => {
          element.scrollTop = 0;
        });
        let checked = 0;
        const controls = scroller.locator(
          "button:not([aria-disabled='true']), input, summary, a[href], select",
        );
        const count = await controls.count();
        for (let index = 0; index < count; index += 1) {
          await controls.nth(index).focus();
          await page.evaluate(
            () =>
              new Promise((settled) =>
                requestAnimationFrame(() => requestAnimationFrame(settled)),
              ),
          );
          const reading = await scroller.evaluate((element) => {
            const focused = document.activeElement;
            if (focused === null || !element.contains(focused)) {
              return null;
            }
            const mask = getComputedStyle(element).maskImage;
            const stops = [...mask.matchAll(/calc\(100% - ([\d.]+)px\)/g)];
            return {
              more: (element as HTMLElement).dataset.scrollMore,
              bottom: focused.getBoundingClientRect().bottom,
              opaqueUntil:
                stops.length < 2
                  ? null
                  : element.getBoundingClientRect().bottom -
                    Number(stops.at(-2)?.[1]),
            };
          });
          if (reading?.opaqueUntil == null || reading.more === "above") {
            continue;
          }
          expect(
            reading.bottom,
            `focused control ${index} ends where the content is opaque`,
          ).toBeLessThanOrEqual(reading.opaqueUntil + 0.5);
          checked += 1;
        }
        expect(
          checked,
          "some control was reached under the fade",
        ).toBeGreaterThan(0);
      });

      test("keeps the clearance for a control brought into view only in the sheet layout", async ({
        page,
      }) => {
        const padding = await page
          .getByTestId("sheet-scroll")
          .evaluate((element) => getComputedStyle(element).scrollPaddingBottom);
        expect(padding).toBe(SHEET_CLEARANCE);
      });
    });
  }
});

test.describe("the Layers side panel", () => {
  test.use({ reducedMotion: "reduce" });

  test("the Layers side panel keeps the fade's own scroll padding, with no cue to clear", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize({ width: 1440, height: 480 });
    await mapPage.goto(`#layers=${LAYERS.join(",")}`);
    await mapPage.openLayers();
    await waitForStableLayout(page);
    const scroller = page.getByTestId("sheet-scroll");
    await expect(scroller).toHaveAttribute("data-scroll-more", /below|both/);
    expect(
      await scroller.evaluate(
        (element) => getComputedStyle(element).scrollPaddingBottom,
      ),
    ).toBe("16px");
  });
});
