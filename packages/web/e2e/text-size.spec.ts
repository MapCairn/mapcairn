// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator, Page } from "@playwright/test";
import { BOTTOM_ROW_MAX_SCREEN_SHARE } from "../../map/src/chrome/bottomRowCap";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { axeViolations, inspectControls } from "./support/a11y";
import { pageTabKey } from "./support/keys";
import { inspectChromeLayout } from "./support/layout";
import { scriptSearch } from "./support/services";
import {
  collapseCredits,
  viewportDetails,
  waitForStableLayout,
} from "./support/states";

/*
 * Resize text and reflow (WCAG 2.2 1.4.4 and 1.4.10). The site has no text
 * size control, so the page's root font size stands in for the browser
 * setting: every size in the app is in rem and follows it. At 100, 150 and
 * 200 percent, on a small phone, a phone and a tablet, with the draw tool at
 * rest and active, in English and the expanded sample language:
 *
 * - every end stack button can be brought fully into the stack's visible box
 *   and is then the element under its own centre, and Tab reaches each one
 *   with the stack scrolling it into view;
 * - the draw toolbar never takes more than half the screen, and every one of
 *   its buttons can be brought fully into view the same way;
 * - the stack and the toolbar say when there is more to scroll to;
 * - nothing floating overlaps or leaves the screen.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });
test.setTimeout(180_000);

const TEXT_SIZES_PERCENT = [100, 150, 200] as const;

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
] as const;

/** Sub-pixel slack for boxes that sit on a fraction of a pixel. */
const PIXEL_SLACK = 1;

/** Points added to the shape in the "drawing" state. */
const POINTS_DRAWN = 3;

/** Sets the root font size, as a browser's text size setting does, and waits for the layout to settle. */
async function setTextSize(page: Page, percent: number): Promise<void> {
  await page.evaluate((value) => {
    document.documentElement.style.fontSize = `${value}%`;
  }, percent);
  await waitForStableLayout(page);
}

/** Starts the draw tool and adds points, so the toolbar shows a shape under way. */
async function drawShape(mapPage: MapPage): Promise<void> {
  await mapPage.startDrawing();
  for (let point = 0; point < POINTS_DRAWN; point += 1) {
    await mapPage.drawAddPoint.click();
    await mapPage.focusMap();
    await mapPage.page.keyboard.press("ArrowRight");
  }
}

/**
 * Scrolls each button of a scroll container into view, as focusing it would,
 * and returns the ones that are then not fully inside `frame` or not the
 * element under their own centre.
 */
function unreachableButtons(
  container: Locator,
  frameTestId: string,
): Promise<string[]> {
  return container.evaluate((element, testId) => {
    const frameElement =
      document.querySelector(`[data-testid="${testId}"]`) ?? element;
    const failures: string[] = [];
    for (const button of element.querySelectorAll<HTMLElement>("button")) {
      if (!button.checkVisibility({ visibilityProperty: true })) {
        continue;
      }
      button.scrollIntoView({ block: "nearest" });
      const box = button.getBoundingClientRect();
      const clip = frameElement.getBoundingClientRect();
      const hit = document.elementFromPoint(
        (box.left + box.right) / 2,
        (box.top + box.bottom) / 2,
      );
      const inside =
        box.top >= clip.top - 1 &&
        box.bottom <= clip.bottom + 1 &&
        box.bottom <= innerHeight + 1 &&
        box.top >= -1;
      const label =
        button.getAttribute("aria-label") ?? button.textContent ?? "a button";
      if (!inside) {
        failures.push(
          `${label} is outside its container (${Math.round(box.top)}-${Math.round(box.bottom)} in ${Math.round(clip.top)}-${Math.round(clip.bottom)}, screen ${innerHeight})`,
        );
      } else if (!(hit && button.contains(hit))) {
        failures.push(
          `${label} is covered by ${hit?.closest("[data-chrome]")?.getAttribute("data-chrome") ?? hit?.tagName} (${Math.round(box.top)}-${Math.round(box.bottom)}) ${hit?.outerHTML.slice(0, 200)}`,
        );
      }
    }
    element.scrollTo({ top: 0 });
    return failures;
  }, frameTestId);
}

/**
 * The height of the fade at an end of a scroll container with more behind it
 * (`tokens.space.md`, 16 px, which does not scale with the text).
 */
const FADE_PX = 16;

/**
 * Where the element with focus is in `container`, as the page sees it now:
 * whether it is the target, fully inside the container, and clear of the fade
 * at each end that has more behind it. The fade can only be cleared where the
 * container is tall enough for the control and a fade at both ends; a smaller
 * window (a small phone at 200 percent) only needs the control fully inside.
 */
function focusState(container: Locator, position: number) {
  return container.evaluate(
    (element, args) => {
      const { index, fade } = args;
      const targets = [
        ...element.querySelectorAll<HTMLElement>("button"),
      ].filter(
        (button) =>
          button.tabIndex >= 0 &&
          !button.hasAttribute("disabled") &&
          button.checkVisibility({ visibilityProperty: true }),
      );
      const target = targets[index];
      if (!target) {
        return { focused: false, detail: `no focusable control ${index}` };
      }
      const box = target.getBoundingClientRect();
      const clip = element.getBoundingClientRect();
      const above = element.scrollTop > 1;
      const below =
        element.scrollTop + element.clientHeight < element.scrollHeight - 1;
      const room = clip.height >= box.height + 2 * fade;
      const topEdge = clip.top + (above && room ? fade : 0);
      const bottomEdge = clip.bottom - (below && room ? fade : 0);
      const inside = box.top >= topEdge - 1 && box.bottom <= bottomEdge + 1;
      return {
        focused: document.activeElement === target,
        detail: inside
          ? "inside"
          : `control ${Math.round(box.top)}-${Math.round(box.bottom)} outside ${Math.round(topEdge)}-${Math.round(bottomEdge)}`,
      };
    },
    { index: position, fade: FADE_PX },
  );
}

/** How many controls of a container are in the Tab order. */
function tabStops(container: Locator): Promise<number> {
  return container.evaluate(
    (element) =>
      [...element.querySelectorAll<HTMLElement>("button")].filter(
        (button) =>
          button.tabIndex >= 0 &&
          !button.hasAttribute("disabled") &&
          button.checkVisibility({ visibilityProperty: true }),
      ).length,
  );
}

/**
 * Tabs from the first control of a scroll container through the last,
 * expecting each to take focus in turn and to sit fully inside the container
 * (and clear of its fade where there is room), so what Tab scrolls to is
 * whole, not a sliver.
 */
async function tabThrough(
  page: Page,
  container: Locator,
  name: string,
): Promise<void> {
  const count = await tabStops(container);
  await container.evaluate((element) => {
    element.scrollTo({ top: 0 });
    element
      .querySelector<HTMLElement>("button:not([disabled]):not([tabindex='-1'])")
      ?.focus();
  });
  for (let index = 0; index < count; index += 1) {
    if (index > 0) {
      await page.keyboard.press(pageTabKey(page));
    }
    expect(
      await focusState(container, index),
      `${name}: control ${index + 1} of ${count} by Tab`,
    ).toEqual({ focused: true, detail: "inside" });
  }
}

/**
 * The draw toolbar's shape switch is one tab stop; its arrow keys move focus
 * between the four options. Each one that takes focus must be fully inside the
 * toolbar's scroll container.
 */
async function arrowThroughShapeSwitch(mapPage: MapPage): Promise<void> {
  const scroller = mapPage.page.getByTestId("draw-toolbar-scroll");
  await mapPage.page
    .getByTestId("draw-mode")
    .locator('[role="radio"][tabindex="0"]')
    .focus();
  for (let press = 0; press < 3; press += 1) {
    await mapPage.page.keyboard.press("ArrowRight");
    const inside = await scroller.evaluate((element) => {
      const focused = document.activeElement;
      if (!(focused instanceof HTMLElement && element.contains(focused))) {
        return "focus left the toolbar";
      }
      const box = focused.getBoundingClientRect();
      const clip = element.getBoundingClientRect();
      return box.top >= clip.top - 1 && box.bottom <= clip.bottom + 1
        ? "inside"
        : `option ${Math.round(box.top)}-${Math.round(box.bottom)} outside ${Math.round(clip.top)}-${Math.round(clip.bottom)}`;
    });
    expect(inside, `shape switch option after ${press + 1} arrow presses`).toBe(
      "inside",
    );
  }
}

/** Scrolls a container to `top` pixels from its start. */
async function scrollContainerTo(
  container: Locator,
  top: number,
): Promise<void> {
  await container.evaluate((element, position) => {
    element.scrollTo({ top: position });
  }, top);
}

/**
 * Checks a scroll container that overflows says so as it scrolls (more below
 * at the top, more on both sides part of the way, more above at the end), and
 * one that does not says there is nothing more.
 */
async function expectScrollAffordance(
  container: Locator,
  context: string,
): Promise<void> {
  const [overflow, client] = await container.evaluate((element) => [
    element.scrollHeight,
    element.clientHeight,
  ]);
  if (overflow <= client + PIXEL_SLACK) {
    await expect(container, context).toHaveAttribute(
      "data-scroll-more",
      "none",
    );
    return;
  }
  const distance = overflow - client;
  await scrollContainerTo(container, 0);
  await expect(container, `${context}: at the top`).toHaveAttribute(
    "data-scroll-more",
    "below",
  );
  // A container that is barely taller than its box has no middle to rest in.
  if (distance > 2 * PIXEL_SLACK) {
    await scrollContainerTo(container, distance / 2);
    await expect(container, `${context}: part of the way`).toHaveAttribute(
      "data-scroll-more",
      "both",
    );
  }
  await scrollContainerTo(container, distance);
  await expect(container, `${context}: at the end`).toHaveAttribute(
    "data-scroll-more",
    "above",
  );
  await scrollContainerTo(container, 0);
}

/** Checks every end stack button is reachable by scrolling and by Tab. */
async function expectEndStackReachable(
  mapPage: MapPage,
  context: string,
): Promise<void> {
  expect(
    await unreachableButtons(
      mapPage.page.getByTestId("end-stack"),
      "end-stack",
    ),
    `${context}: end stack`,
  ).toEqual([]);
  await tabThrough(
    mapPage.page,
    mapPage.page.getByTestId("end-stack"),
    "end stack",
  );
}

/** Checks the draw toolbar stays within its share of the screen and every button is reachable by scrolling. */
async function expectDrawToolbarReachable(
  mapPage: MapPage,
  context: string,
  screenHeight: number,
): Promise<void> {
  const box = await mapPage.drawToolbar.boundingBox();
  if (!box) {
    throw new Error("The draw toolbar has no box.");
  }
  expect(
    box.height / screenHeight,
    `${context}: share of the screen the toolbar takes`,
  ).toBeLessThanOrEqual(
    BOTTOM_ROW_MAX_SCREEN_SHARE + PIXEL_SLACK / screenHeight,
  );
  expect(
    await unreachableButtons(mapPage.drawToolbar, "draw-toolbar"),
    `${context}: draw toolbar`,
  ).toEqual([]);
  await tabThrough(
    mapPage.page,
    mapPage.page.getByTestId("draw-toolbar-scroll"),
    `${context}: draw toolbar`,
  );
  await expectShapeSwitchApart(mapPage, context);
}

/** Checks no two options of the shape switch overlap, whatever the text size or language. */
async function expectShapeSwitchApart(
  mapPage: MapPage,
  context: string,
): Promise<void> {
  const boxes = await mapPage.page
    .getByTestId("draw-mode")
    .locator('[role="radio"]')
    .evaluateAll((radios) =>
      radios.map((radio) => {
        const box = radio.getBoundingClientRect();
        return {
          name: radio.textContent?.trim() ?? "",
          left: box.left,
          right: box.right,
          top: box.top,
          bottom: box.bottom,
        };
      }),
    );
  expect(boxes, `${context}: shape switch options`).toHaveLength(4);
  const overlaps = boxes.flatMap((first, index) =>
    boxes.slice(index + 1).flatMap((second) => {
      const width =
        Math.min(first.right, second.right) - Math.max(first.left, second.left);
      const height =
        Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
      return width > 0.5 && height > 0.5
        ? [
            `${first.name} overlaps ${second.name} by ${Math.round(width)}x${Math.round(height)}`,
          ]
        : [];
    }),
  );
  expect(overlaps, `${context}: shape switch options`).toEqual([]);
}

/** Checks the search pill and the credits button are fully on screen and nothing floating collides. */
async function expectChromeClear(mapPage: MapPage): Promise<void> {
  const page = mapPage.page;
  await expect(mapPage.creditsButton).toBeInViewport({ ratio: 1 });
  await expect(page.locator('[data-chrome="top-start"]')).toBeInViewport({
    ratio: 1,
  });
  const report = await inspectChromeLayout(page);
  const details = JSON.stringify(report.boxes);
  expect(report.overlaps, details).toEqual([]);
  expect(report.outside, details).toEqual([]);
  expect(report.obscured, details).toEqual([]);
}

/** Runs axe and the control checks on the page as it is. */
async function expectAccessible(page: Page, context: string): Promise<void> {
  expect(await axeViolations(page), context).toEqual([]);
  const controls = await inspectControls(page);
  expect(controls.unnamed, context).toEqual([]);
  expect(controls.tooSmall, context).toEqual([]);
}

/** Finishes the shape and closes the draw tool. */
async function stopDrawing(mapPage: MapPage): Promise<void> {
  await mapPage.drawRemove.click();
  await mapPage.drawPrimary.click();
  await expect(mapPage.drawToolbar).toHaveCount(0);
}

/**
 * Scrolls a container to its start, its middle and its end, and returns the
 * controls the "more below" cue covers at any of them. A cue that is not
 * showing covers nothing.
 */
function controlsUnderCue(
  scroller: Locator,
  cueTestId: string,
): Promise<string[]> {
  return scroller.evaluate(async (element, testId) => {
    const cue = document.querySelector<HTMLElement>(
      `[data-testid="${testId}"]`,
    );
    const failures: string[] = [];
    if (!cue) {
      return [`no cue ${testId}`];
    }
    const frames = () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
    const distance = element.scrollHeight - element.clientHeight;
    for (const top of [0, distance / 2, distance]) {
      element.scrollTo({ top });
      await frames();
      if (getComputedStyle(cue).display === "none") {
        continue;
      }
      const cueBox = cue.getBoundingClientRect();
      const scrollerBox = element.getBoundingClientRect();
      for (const control of element.querySelectorAll<HTMLElement>(
        "button, [role='radio']",
      )) {
        if (!control.checkVisibility({ visibilityProperty: true })) {
          continue;
        }
        // Only the part of the control the scroller shows can be covered.
        const box = control.getBoundingClientRect();
        const shownTop = Math.max(box.top, scrollerBox.top);
        const shownBottom = Math.min(box.bottom, scrollerBox.bottom);
        const width =
          Math.min(box.right, cueBox.right) - Math.max(box.left, cueBox.left);
        const height =
          Math.min(shownBottom, cueBox.bottom) - Math.max(shownTop, cueBox.top);
        if (width > 1 && height > 1) {
          failures.push(
            `the cue covers ${control.getAttribute("aria-label") ?? control.textContent?.trim()} at scroll ${Math.round(top)}`,
          );
        }
      }
    }
    element.scrollTo({ top: 0 });
    return failures;
  }, cueTestId);
}

/** Opens a page at a phone size, with text at 200 percent, the credits collapsed and the layout still. */
async function openAtLargeText(
  page: Page,
  mapPage: MapPage,
  viewport: { readonly width: number; readonly height: number },
): Promise<void> {
  await page.setViewportSize(viewport);
  await scriptSearch(page);
  await mapPage.goto();
  await setTextSize(page, 200);
  await collapseCredits(mapPage);
}

/** The words of the shape switch's options, grouped by the row they sit on. */
async function shapeSwitchRows(mapPage: MapPage): Promise<string[][]> {
  const options = await mapPage.page
    .getByTestId("draw-mode")
    .locator('[role="radio"]')
    .evaluateAll((radios) =>
      radios.map((radio) => ({
        name: radio.textContent?.trim() ?? "",
        top: Math.round(radio.getBoundingClientRect().top),
      })),
    );
  const rows = new Map<number, string[]>();
  for (const { name, top } of options) {
    rows.set(top, [...(rows.get(top) ?? []), name]);
  }
  return [...rows.values()];
}

for (const language of [null, "en-XA"] as const) {
  test.describe(`text size, ${language ?? "English"}`, () => {
    test.use({ language });

    test("the bar's buttons are all reachable and its cue covers none at 200 percent on 320 by 568", async ({
      page,
      mapPage,
    }) => {
      await openAtLargeText(page, mapPage, { width: 320, height: 568 });
      await waitForStableLayout(page);
      const scroller = page.getByTestId("tool-bar-scroll");
      expect(await unreachableButtons(scroller, "tool-bar-scroll")).toEqual([]);
      expect(await controlsUnderCue(scroller, "tool-bar-more")).toEqual([]);
    });

    for (const percent of [100, 200]) {
      test(`no bar label is wider than its button at ${percent} percent on 320 by 568`, async ({
        page,
        mapPage,
      }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await scriptSearch(page);
        await mapPage.goto();
        await setTextSize(page, percent);
        await collapseCredits(mapPage);
        await waitForStableLayout(page);
        const tooWide = await page
          .getByTestId("tool-bar-scroll")
          .locator("button")
          .evaluateAll((buttons) =>
            buttons.flatMap((button) => {
              const label = button.querySelector("span:last-child");
              const room = button.getBoundingClientRect().width;
              const need = label?.scrollWidth ?? 0;
              return need > room
                ? [`${label?.textContent}: needs ${need}, has ${room}`]
                : [];
            }),
          );
        expect(tooWide).toEqual([]);
      });
    }

    test("every control of the Layers sheet can be scrolled into the screen, and none is cut at its sides, at 200 percent on 320 by 568", async ({
      page,
      mapPage,
    }) => {
      await openAtLargeText(page, mapPage, { width: 320, height: 568 });
      await mapPage.openLayers();
      // At the half detent only a strip of the content shows, so the controls are reached at the full one.
      await mapPage.sheetHandle.click();
      await expect(mapPage.sheet).toHaveAttribute("data-detent", "full");
      await waitForStableLayout(page);
      const failures = await page
        .getByTestId("sheet-scroll")
        .evaluate((content) => {
          const surface = content.closest<HTMLElement>("[data-chrome='sheet']");
          const side = surface?.getBoundingClientRect();
          const found: string[] = [];
          for (const button of content.querySelectorAll<HTMLElement>(
            "button",
          )) {
            if (!button.checkVisibility({ visibilityProperty: true })) {
              continue;
            }
            // Scroll the control to the top of the content, as far as the content goes.
            const top = content.getBoundingClientRect().top;
            content.scrollTop += button.getBoundingClientRect().top - top;
            const box = button.getBoundingClientRect();
            const label =
              button.getAttribute("aria-label") ?? button.textContent?.trim();
            if (box.top < top - 1 || box.bottom > innerHeight + 1) {
              found.push(
                `${label} cannot be scrolled into the screen (${Math.round(box.top)}-${Math.round(box.bottom)})`,
              );
            }
            if (
              side &&
              (box.left < side.left - 1 || box.right > side.right + 1)
            ) {
              found.push(`${label} is cut at the side of the sheet`);
            }
          }
          return found;
        });
      expect(failures).toEqual([]);
    });

    test("the credits popup shows its full text inside the screen at 200 percent on 320 by 568", async ({
      page,
      mapPage,
    }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await scriptSearch(page);
      await mapPage.goto();
      await setTextSize(page, 200);
      const popover = page.locator('[data-chrome="attribution-popover"]');
      await expect(popover).toBeVisible();
      const overflow = await popover.evaluate((element) => {
        const clip = element.getBoundingClientRect();
        const clipped = [...element.querySelectorAll<HTMLElement>("*")]
          .filter(
            (child) => child.getBoundingClientRect().right > clip.right + 1,
          )
          .map((child) => child.textContent?.trim());
        return {
          clipped,
          scrolls: element.scrollWidth > element.clientWidth + 1,
          right: Math.round(clip.right),
          screen: innerWidth,
        };
      });
      expect(overflow.clipped).toEqual([]);
      expect(overflow.scrolls).toBe(false);
      expect(overflow.right).toBeLessThanOrEqual(overflow.screen);
    });

    for (const detent of ["half", "full"] as const) {
      test(`the last control of the Settings sheet takes focus clear of the sheet's cue at the ${detent} detent, at 200 percent on 390 by 844`, async ({
        page,
        mapPage,
      }) => {
        await openAtLargeText(page, mapPage, { width: 390, height: 844 });
        await mapPage.openSettings();
        if (detent === "full") {
          await mapPage.sheetHandle.click();
          await expect(mapPage.sheet).toHaveAttribute("data-detent", "full");
        }
        const controlCount = await page
          .getByTestId("sheet-scroll")
          .evaluate((scroller) => {
            const controls = [
              ...scroller.querySelectorAll<HTMLElement>(
                "button, select, input, a[href]",
              ),
            ].filter((shown) => shown.getClientRects().length > 0);
            controls[controls.length - 1]?.setAttribute(
              "data-last-control",
              "",
            );
            return controls.length;
          });
        expect(controlCount).toBeGreaterThan(0);
        // By keyboard: the sheet brings a control into sight only for focus a keyboard moved.
        await page.getByTestId("sheet-title").focus();
        for (let tab = 0; tab < controlCount; tab += 1) {
          await page.keyboard.press(pageTabKey(page));
          if (await page.locator("[data-last-control]:focus").count()) {
            break;
          }
        }
        await expect(page.locator("[data-last-control]")).toBeFocused();
        await waitForStableLayout(page);
        const gap = await page.evaluate(() => {
          const control = document.querySelector("[data-last-control]");
          const cue = document.querySelector('[data-testid="sheet-more"]');
          if (!control || !cue) {
            return null;
          }
          const shown = getComputedStyle(cue).display !== "none";
          return shown
            ? cue.getBoundingClientRect().top -
                control.getBoundingClientRect().bottom
            : Number.POSITIVE_INFINITY;
        });
        expect(gap).not.toBeNull();
        expect(gap).toBeGreaterThanOrEqual(0);
      });
    }

    test("the bar's cue in the panel layout is gone at the end without the scroller changing height, at 200 percent on 844 by 390", async ({
      page,
      mapPage,
    }) => {
      await openAtLargeText(page, mapPage, { width: 844, height: 390 });
      await waitForStableLayout(page);
      const scroller = page.getByTestId("tool-bar-scroll");
      await expect(scroller).toHaveAttribute("data-scroll-more", "below");
      const before = await scroller.evaluate((element) => element.clientHeight);
      await scroller.evaluate((element) => {
        element.scrollTo({ top: element.scrollHeight });
      });
      await expect(scroller).toHaveAttribute("data-scroll-more", "above");
      await expect(page.getByTestId("tool-bar-more")).toBeHidden();
      expect(await scroller.evaluate((element) => element.clientHeight)).toBe(
        before,
      );
    });

    test("the draw toolbar stays inside the screen and scrolls nothing sideways at 200 percent on 768 by 1024", async ({
      page,
      mapPage,
    }) => {
      await openAtLargeText(page, mapPage, { width: 768, height: 1024 });
      await mapPage.startDrawing();
      await waitForStableLayout(page);
      const fit = await mapPage.drawToolbar.evaluate((toolbar) => {
        const box = toolbar.getBoundingClientRect();
        return {
          insideChrome: box.left >= 0 && box.right <= innerWidth,
          sideways: toolbar.scrollWidth > toolbar.clientWidth + 1,
        };
      });
      expect(fit).toEqual({ insideChrome: true, sideways: false });
    });

    for (const { width, height, dark } of [
      { width: 320, height: 568, dark: true },
      { width: 390, height: 844, dark: false },
    ]) {
      test(`the shape switch leaves no word alone on a row, and its cue covers no control, at 200 percent on ${width} by ${height}`, async ({
        page,
        mapPage,
      }) => {
        await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
        await openAtLargeText(page, mapPage, { width, height });
        await mapPage.startDrawing();
        await waitForStableLayout(page);
        const rows = await shapeSwitchRows(mapPage);
        // One row of four, two of two or a column: every row holds as many words as the first.
        expect(
          rows.every((row) => row.length === rows[0]?.length),
          JSON.stringify(rows),
        ).toBe(true);
        expect(
          await controlsUnderCue(
            page.getByTestId("draw-toolbar-scroll"),
            "draw-toolbar-more",
          ),
        ).toEqual([]);
      });
    }

    for (const open of ["openSettings", "openLayers"] as const) {
      test(`a half-height sheet says there is more below, until the end is reached (${open}) at 200 percent on 390 by 844`, async ({
        page,
        mapPage,
      }) => {
        await openAtLargeText(page, mapPage, { width: 390, height: 844 });
        await mapPage[open]();
        await waitForStableLayout(page);
        await expect(mapPage.sheet).toHaveAttribute("data-detent", "half");
        const content = page.getByTestId("sheet-scroll");
        const cue = page.getByTestId("sheet-more");
        await expect(content).toHaveAttribute("data-scroll-more", "below");
        await expect(cue).toBeVisible();
        const box = await cue.boundingBox();
        expect(box && box.y + box.height).toBeLessThanOrEqual(844);
        await content.evaluate((element) => {
          element.scrollTo({ top: element.scrollHeight });
        });
        await expect(content).toHaveAttribute("data-scroll-more", "above");
        await expect(cue).toBeHidden();
      });
    }

    test("the command palette says there are more rows below, until the end is reached, at 200 percent on 390 by 844", async ({
      page,
      mapPage,
    }) => {
      await openAtLargeText(page, mapPage, { width: 390, height: 844 });
      await mapPage.commandsButton.click();
      const list = page.getByTestId("palette-list");
      const cue = page.getByTestId("palette-more");
      await expect(list).toHaveAttribute("data-scroll-more", "below");
      await expect(cue).toBeVisible();
      await list.evaluate((element) => {
        element.scrollTo({ top: element.scrollHeight });
      });
      await expect(list).toHaveAttribute("data-scroll-more", "above");
      await expect(cue).toBeHidden();
    });

    test("the end stack keeps its place, faded out, while the search results open at 390 by 844", async ({
      page,
      mapPage,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await scriptSearch(page);
      await mapPage.goto();
      await collapseCredits(mapPage);
      const stack = page.locator('[data-chrome="end-stack"]');
      const rectOf = (locator: Locator) =>
        locator.evaluate((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return [x, y, width, height];
        });
      const boxes = async () => [
        await rectOf(stack),
        await rectOf(mapPage.locateButton),
      ];
      const before = await boxes();
      await mapPage.search("cape");
      await expect(mapPage.searchOptions.first()).toBeVisible();
      await waitForStableLayout(page);
      await expect(stack).toHaveCSS("opacity", "0");
      expect(await boxes()).toEqual(before);
    });

    test("the end stack gives way under the half-height Layers sheet, so Locate me is never shown in part, at 200 percent on 320 by 568", async ({
      page,
      mapPage,
    }) => {
      await openAtLargeText(page, mapPage, { width: 320, height: 568 });
      await mapPage.openLayers();
      await waitForStableLayout(page);
      await expect(mapPage.sheet).toHaveAttribute("data-detent", "half");
      const stack = page.locator('[data-chrome="end-stack"]');
      await expect(stack).toHaveAttribute("data-crowded", "true");
      await expect(mapPage.locateButton).toBeHidden();
      await mapPage.sheetClose.click();
      await waitForStableLayout(page);
      await expect(stack).toHaveAttribute("data-crowded", "false");
      await expect(mapPage.locateButton).toBeVisible();
      await expect(mapPage.locateButton).toBeInViewport({ ratio: 1 });
    });

    for (const viewport of VIEWPORTS) {
      test(
        `every control is reachable at ${viewport.width}x${viewport.height}`,
        viewportDetails(viewport),
        async ({ page, mapPage }) => {
          await page.setViewportSize(viewport);
          await scriptSearch(page);
          for (const percent of TEXT_SIZES_PERCENT) {
            for (const drawing of [false, true]) {
              const state = drawing ? "drawing" : "at rest";
              await test.step(`${percent} percent, ${state}`, async () => {
                const context = `${percent}% at ${viewport.width}x${viewport.height}, ${state}`;
                await mapPage.goto();
                await setTextSize(page, percent);
                await collapseCredits(mapPage);
                if (drawing) {
                  await drawShape(mapPage);
                }
                await waitForStableLayout(page);

                await expectEndStackReachable(mapPage, context);
                if (drawing) {
                  await expectDrawToolbarReachable(
                    mapPage,
                    context,
                    viewport.height,
                  );
                }
                await expectChromeClear(mapPage);

                await expectScrollAffordance(
                  page.getByTestId("end-stack"),
                  `${context}: end stack`,
                );
                if (drawing) {
                  await expectScrollAffordance(
                    page.getByTestId("draw-toolbar-scroll"),
                    `${context}: draw toolbar`,
                  );
                  await arrowThroughShapeSwitch(mapPage);
                }
              });
            }
          }
        },
      );
    }

    test("the shape switch keeps its words apart at 200 percent text and 320 px wide", async ({
      page,
      mapPage,
    }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await scriptSearch(page);
      await mapPage.goto();
      await setTextSize(page, 200);
      await collapseCredits(mapPage);
      await mapPage.startDrawing();
      await waitForStableLayout(page);
      await expectShapeSwitchApart(mapPage, "200% at 320x568");
    });

    test("the fade gives way to a full-strength edge in forced colours, and every control is still reachable", async ({
      page,
      mapPage,
    }) => {
      await page.setViewportSize({ width: 390, height: 640 });
      await page.emulateMedia({ forcedColors: "active" });
      await scriptSearch(page);
      await mapPage.goto();
      await setTextSize(page, 200);
      await collapseCredits(mapPage);
      await drawShape(mapPage);
      await waitForStableLayout(page);
      for (const [testId, name, overflows] of [
        ["end-stack", "end stack", false],
        ["draw-toolbar-scroll", "draw toolbar", true],
      ] as const) {
        const container = page.getByTestId(testId);
        if (overflows) {
          await expect(
            container,
            `${name} has more to scroll to`,
          ).not.toHaveAttribute("data-scroll-more", "none");
        }
        const mask = await container.evaluate((element) => {
          const style = getComputedStyle(element);
          return `${style.maskImage}|${style.webkitMaskImage}`;
        });
        expect(mask, `${name} mask in forced colours`).toBe("none|none");
        expect(
          await unreachableButtons(container, testId),
          `${name} in forced colours`,
        ).toEqual([]);
      }
      await tabThrough(page, page.getByTestId("end-stack"), "end stack");
    });

    test.describe("axe at large text @a11y", () => {
      for (const viewport of [VIEWPORTS[0], VIEWPORTS[1]]) {
        test(`passes at 200 percent and ${viewport.width}x${viewport.height} in both themes @a11y`, async ({
          page,
          mapPage,
        }) => {
          await page.setViewportSize(viewport);
          await scriptSearch(page);
          await mapPage.goto();
          await setTextSize(page, 200);
          await collapseCredits(mapPage);
          for (const colorScheme of ["light", "dark"] as const) {
            await page.emulateMedia({ colorScheme });
            await expect(page.locator("html")).toHaveAttribute(
              "data-theme",
              colorScheme,
            );
            await waitForStableLayout(page);
            await expectAccessible(page, `${colorScheme}, at rest`);
            await drawShape(mapPage);
            await waitForStableLayout(page);
            await expectAccessible(page, `${colorScheme}, drawing`);
            await stopDrawing(mapPage);
          }
        });
      }
    });
  });
}
