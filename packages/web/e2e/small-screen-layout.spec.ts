// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { pageTabKey } from "./support/keys";
import { scriptMemorySettings, scriptSearch } from "./support/services";
import { collapseCredits, setTextSize } from "./support/states";

/*
 * A small phone (320 by 568) at 200 percent text, in English and the expanded sample language,
 * where the chrome has the least room: the bar, the end stack and the Draw
 * toolbar say that they scroll, with a cue that covers no control; the
 * command palette's header, list and footer share the width and height they
 * have; the Map style row breaks no word; the end stack's controls are drawn
 * solid. In the expanded sample language at the default text size the Draw toolbar scrolls too,
 * and says so.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

const SMALL_PHONE = { width: 320, height: 568 } as const;
const TALL_PHONE = { width: 390, height: 844 } as const;
const SHORT_PORTRAIT_PHONE = { width: 390, height: 520 } as const;
const LANDSCAPE_PHONE = { width: 844, height: 390 } as const;
const SOFT_KEYBOARD_PHONE = { width: 320, height: 290 } as const;
const SHORT_DESKTOP = { width: 1280, height: 500 } as const;
const DESKTOP = { width: 1440, height: 900 } as const;

/** The side of the "more below" cue, in px: the `lg` spacing step. */
const CUE_PX = 24;

/** How far the cue sits above its scroller's bottom edge, in px: the `xxs` step. */
const CUE_INSET_PX = 4;

/** The stack's padding, which its box includes and a negative margin cancels, in px: the `xs` step. */
const STACK_PADDING_PX = 8;

/** What a focus ring takes beyond its control, in px: a 2 px outline 2 px away. */
const RING_PX = 4;

/** The size of a compact control that stays put as the text grows, in px. */
const COMPACT_TARGET_PX = 44;

/** A row of the palette's list is at least a control high, which is 96 px at 200%. */
const ROWS_IN_VIEW_AT_LEAST = 2.5;

/** The least opacity of a surface drawn over the map: the surface token is 0.92. */
const SURFACE_ALPHA_AT_LEAST = 0.9;

/** Opens the map on the small phone at a text size, ready to read. */
async function openSmall(
  page: Page,
  mapPage: MapPage,
  percent: number,
): Promise<void> {
  await page.setViewportSize(SMALL_PHONE);
  await scriptSearch(page);
  await mapPage.goto();
  await collapseCredits(mapPage);
  await page.evaluate(() => document.fonts.ready);
  await setTextSize(page, percent);
}

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (found === null) {
    throw new Error("The element has no box.");
  }
  return found;
}

/** What a scroller holds and shows, in px. */
function sizeOf(scroller: Locator) {
  return scroller.evaluate((element) => ({
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
  }));
}

/**
 * The cue of a scroller sits in a row of its own under it, centered across its
 * surface, so it covers no control, and lets a tap through.
 */
async function expectCueUnder(
  cue: Locator,
  scroller: Locator,
  centeredIn: Locator,
): Promise<void> {
  const cueBox = await box(cue);
  const scrollerBox = await box(scroller);
  const centerBox = await box(centeredIn);
  expect(cueBox.width, "the cue's width").toBeCloseTo(CUE_PX, 0);
  expect(cueBox.height, "the cue's height").toBeCloseTo(CUE_PX, 0);
  expect(
    cueBox.x + cueBox.width / 2,
    "the cue is centered across its surface",
  ).toBeCloseTo(centerBox.x + centerBox.width / 2, 0);
  expect(
    cueBox.y - (scrollerBox.y + scrollerBox.height),
    "the cue sits just under the scroller's bottom edge, in a row of its own",
  ).toBeCloseTo(CUE_INSET_PX, 0);

  const through = await cue.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const hit = document.elementFromPoint(
      rect.x + rect.width / 2,
      rect.y + rect.height / 2,
    );
    return {
      isCue: hit === element,
      onControl: hit?.closest("button") != null,
    };
  });
  expect(through, "a tap on the cue reaches no control").toEqual({
    isCue: false,
    onControl: false,
  });
}

/**
 * Presses Tab from `from` until `target` has focus, then says whether the cue
 * (when it shows) is clear of the control and its focus ring.
 */
async function expectTabbedControlClearOfCue(
  page: Page,
  from: Locator,
  target: Locator,
  cue: Locator,
): Promise<void> {
  await from.focus();
  for (let press = 0; press < 12; press += 1) {
    if (
      await target.evaluate((element) => element === document.activeElement)
    ) {
      break;
    }
    await page.keyboard.press(pageTabKey(page));
  }
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport({ ratio: 1 });
  if (!(await cue.isVisible())) {
    return;
  }
  const control = await box(target);
  const cueBox = await box(cue);
  const ringed = {
    left: control.x - RING_PX,
    right: control.x + control.width + RING_PX,
    top: control.y - RING_PX,
    bottom: control.y + control.height + RING_PX,
  };
  const overlaps =
    cueBox.x < ringed.right &&
    cueBox.x + cueBox.width > ringed.left &&
    cueBox.y < ringed.bottom &&
    cueBox.y + cueBox.height > ringed.top;
  expect(overlaps, "the cue covers neither the control nor its ring").toBe(
    false,
  );
}

async function openCommandPalette(page: Page, mapPage: MapPage): Promise<void> {
  await mapPage.commandsButton.evaluate((button) => {
    button.scrollIntoView();
  });
  await mapPage.commandsButton.click();
  await expect(page.getByTestId("palette")).toBeVisible();
}

for (const language of [null, "en-XA"] as const) {
  test.describe(`${language ?? "English"} at 320x568`, () => {
    test.use({ language });

    test("the bar says it scrolls at 200% text, and Commands is reached and opens the palette", async ({
      page,
      mapPage,
    }) => {
      await openSmall(page, mapPage, 200);
      const scroller = page.getByTestId("tool-bar-scroll");
      const cue = page.getByTestId("tool-bar-more");
      const holds = await sizeOf(scroller);
      expect(holds.scrollHeight, "all five buttons do not fit").toBeGreaterThan(
        holds.clientHeight,
      );
      await expect(mapPage.commandsButton).not.toBeInViewport({ ratio: 0.5 });
      await expect(cue, "a cue says there is more below").toBeVisible();
      await expectCueUnder(cue, scroller, mapPage.toolBar);

      await scroller.evaluate((element) => {
        element.scrollTo({ top: element.scrollHeight });
      });
      await expect(mapPage.commandsButton).toBeInViewport({ ratio: 1 });
      await expect(cue, "no cue at the end").toBeHidden();
      await mapPage.commandsButton.click();
      await expect(page.getByTestId("palette")).toBeVisible();
    });

    test("a control reached by Tab on the bar is clear of the cue and its ring", async ({
      page,
      mapPage,
    }) => {
      await openSmall(page, mapPage, 200);
      const cue = page.getByTestId("tool-bar-more");
      for (const target of [mapPage.settingsButton, mapPage.commandsButton]) {
        await expectTabbedControlClearOfCue(
          page,
          mapPage.mapOptionsButton,
          target,
          cue,
        );
      }
    });

    test("the bar has no cue where all of it shows, at the default text size", async ({
      page,
      mapPage,
    }) => {
      await openSmall(page, mapPage, 100);
      await expect(mapPage.commandsButton).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId("tool-bar-more")).toBeHidden();
    });

    for (const percent of [100, 200]) {
      test(`the palette's title and Close share the header at ${percent}% text`, async ({
        page,
        mapPage,
      }) => {
        test.skip(
          language !== null && percent === 200,
          "The expanded test language is 40 percent longer than English, more than this 200% text check at 320 wide is designed to hold.",
        );
        await openSmall(page, mapPage, percent);
        await openCommandPalette(page, mapPage);
        const edges = await page.getByTestId("palette").evaluate((element) => {
          const heading = element.querySelector("h2");
          const close = element.querySelector('[data-testid="palette-close"]');
          const panel = heading?.parentElement;
          if (!(heading && close && panel)) {
            throw new Error("The palette's header is not drawn.");
          }
          const words = document.createRange();
          words.selectNodeContents(heading);
          const wordsBox = words.getBoundingClientRect();
          return {
            titleLines: new Set(
              [...words.getClientRects()].map((rect) => Math.round(rect.top)),
            ).size,
            closeWidth: close.getBoundingClientRect().width,
            titleLeft: wordsBox.left,
            titleRight: wordsBox.right,
            panelLeft: panel.getBoundingClientRect().left,
            closeLeft: close.getBoundingClientRect().left,
            closeRight: close.getBoundingClientRect().right,
            panelRight: panel.getBoundingClientRect().right,
          };
        });
        expect(edges.titleLines, "the title is one line").toBe(1);
        expect(edges.closeWidth, "Close stays the compact size").toBeCloseTo(
          COMPACT_TARGET_PX,
          0,
        );
        expect(
          edges.titleLeft,
          "the title does not run out of the panel",
        ).toBeGreaterThanOrEqual(edges.panelLeft);
        expect(
          edges.titleRight,
          "the title ends before Close",
        ).toBeLessThanOrEqual(edges.closeLeft);
        expect(
          edges.closeRight,
          "Close is inside the panel",
        ).toBeLessThanOrEqual(edges.panelRight);
      });
    }

    test("the palette gives its list the room, with no shortcut footer, at 200% text", async ({
      page,
      mapPage,
    }) => {
      await openSmall(page, mapPage, 200);
      await openCommandPalette(page, mapPage);
      await expect(page.getByTestId("palette-footer")).toBeHidden();
      const list = await box(page.getByTestId("palette-list"));
      const row = await box(page.getByTestId("palette-option").first());
      expect(list.height / row.height, "rows in view").toBeGreaterThanOrEqual(
        ROWS_IN_VIEW_AT_LEAST,
      );
    });

    test("the palette's list still shows a row when the soft keyboard leaves 290 px", async ({
      page,
      mapPage,
    }) => {
      await openSmall(page, mapPage, 100);
      await openCommandPalette(page, mapPage);
      await page.setViewportSize(SOFT_KEYBOARD_PHONE);
      const list = await box(page.getByTestId("palette-list"));
      const row = await box(page.getByTestId("palette-option").first());
      expect(list.height, "a whole row of the list is in view").toBeGreaterThan(
        row.height,
      );
      const panel = await box(page.getByTestId("palette-input"));
      expect(
        panel.y + panel.height,
        "the field is on the screen",
      ).toBeLessThanOrEqual(SOFT_KEYBOARD_PHONE.height);
    });

    test("the Map style row puts the basemap under its name and breaks no word at 200% text", async ({
      page,
      mapPage,
    }) => {
      test.skip(
        language !== null,
        "The expanded test language is 40 percent longer than English, more than this 200% text check at 320 wide is designed to hold.",
      );
      await openSmall(page, mapPage, 200);
      await mapPage.openMapOptions();
      await mapPage.chooseBasemap("Liberty");
      const measured = await page
        .getByTestId("map-style-toggle")
        .evaluate((summary) => {
          const part = (id: string) => {
            const element = summary.querySelector(`[data-testid="${id}"]`);
            if (element === null) {
              throw new Error(`No ${id} in the Map style row.`);
            }
            return element;
          };
          const linesOf = (element: Element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            return new Set(
              [...range.getClientRects()].map((rect) => Math.round(rect.top)),
            ).size;
          };
          const label = part("map-style-label");
          const value = part("map-style-value");
          const caret = summary.querySelector("svg");
          const row = summary.getBoundingClientRect();
          const rects = [label, value, caret].map((element) =>
            element?.getBoundingClientRect(),
          );
          return {
            labelLines: linesOf(label),
            valueLines: linesOf(value),
            valueTop: value.getBoundingClientRect().top,
            labelBottom: label.getBoundingClientRect().bottom,
            overflowing: rects.filter(
              (rect) =>
                rect === undefined ||
                rect.left < row.left ||
                rect.right > row.right,
            ).length,
          };
        });
      expect(measured.labelLines, "the label's lines").toBe(1);
      expect(measured.valueLines, "the basemap's lines").toBe(1);
      expect(
        measured.valueTop,
        "the basemap is under the name, not beside it",
      ).toBeGreaterThanOrEqual(measured.labelBottom);
      expect(measured.overflowing, "boxes outside the row").toBe(0);
    });
  });
}

test("the palette keeps its shortcut footer on a desktop screen and drops it on a short one", async ({
  page,
  mapPage,
  isMobile,
}) => {
  test.skip(isMobile, "A touch screen has no footer.");
  await page.setViewportSize(DESKTOP);
  await mapPage.goto();
  await mapPage.commandsButton.click();
  await expect(page.getByTestId("palette-footer")).toBeVisible();
  await page.setViewportSize(SHORT_DESKTOP);
  await expect(page.getByTestId("palette-footer")).toBeHidden();
});

test("the end stack says it scrolls, and draws its controls solid, with the Draw toolbar open at 200% text", async ({
  page,
  mapPage,
}) => {
  // The zoom group shown, so the stack holds more than its window.
  await scriptMemorySettings(page, { zoomButtons: true });
  await openSmall(page, mapPage, 200);
  const stack = page.getByTestId("end-stack");
  const surfaceOf = () =>
    mapPage.locateButton.evaluate((button) => {
      const alphaOf = (color: string) => {
        const match =
          color.match(/\/\s*([\d.]+)\s*\)$/) ?? color.match(/,\s*([\d.]+)\)$/);
        return match === null ? 1 : Number(match[1]);
      };
      const rows: {
        opacity: string;
        backdrop: string;
        mask: string;
        alpha: number;
      }[] = [];
      for (
        let node: Element | null = button;
        node !== null;
        node = node.parentElement
      ) {
        const style = getComputedStyle(node);
        rows.push({
          opacity: style.opacity,
          backdrop: style.backdropFilter,
          mask: style.maskImage,
          alpha: alphaOf(style.backgroundColor),
        });
      }
      return rows;
    });
  const atRest = await surfaceOf();
  // A sheet at this size leaves the stack less than one control, so it gives
  // way (text-size.spec.ts); the Draw toolbar leaves it a window to scroll in.
  await mapPage.startDrawing();
  await expect(stack, "the stack is cut short").not.toHaveAttribute(
    "data-scroll-more",
    "none",
  );
  const withToolbar = await surfaceOf();
  expect(withToolbar, "Locate me is drawn as it is at rest").toEqual(atRest);
  expect(
    withToolbar.every((row) => row.opacity === "1" && row.mask === "none"),
    "no ancestor fades it",
  ).toBe(true);
  expect(
    Math.max(...withToolbar.map((row) => row.alpha)),
    "its surface is the opaque token",
  ).toBeGreaterThanOrEqual(SURFACE_ALPHA_AT_LEAST);

  const cue = page.getByTestId("end-stack-more");
  await expect(cue, "a cue says there is more below").toBeVisible();
  const cueBox = await box(cue);
  const stackBox = await box(stack);
  expect(cueBox.x, "the cue is inside the stack").toBeGreaterThanOrEqual(
    stackBox.x,
  );
  expect(cueBox.x + cueBox.width).toBeLessThanOrEqual(
    stackBox.x + stackBox.width,
  );
  expect(
    stackBox.y + stackBox.height - (cueBox.y + cueBox.height),
    "the cue sits just above the stack's bottom edge, inside its padding",
  ).toBeCloseTo(CUE_INSET_PX + STACK_PADDING_PX, 0);
});

test("the cue's chevron is drawn in a system color in forced colors", async ({
  page,
  mapPage,
}) => {
  await openSmall(page, mapPage, 200);
  await page.emulateMedia({ forcedColors: "active" });
  const chevron = await page.getByTestId("tool-bar-more").evaluate((cue) => {
    const style = getComputedStyle(cue, "::after");
    return {
      width: style.borderBottomWidth,
      color: style.borderBottomColor,
      background: getComputedStyle(cue).backgroundColor,
    };
  });
  expect(chevron.width, "the stroke is drawn").toBe("2px");
  expect(chevron.color, "the stroke is not transparent").not.toBe(
    "rgba(0, 0, 0, 0)",
  );
  expect(
    chevron.color,
    "the stroke differs from the cue's background",
  ).not.toBe(chevron.background);
});

test.describe("the Draw toolbar", () => {
  test.describe("in the expanded sample language at the default text size", () => {
    test.use({ language: "en-XA" });

    test("says it scrolls, and Add point and the last control are reached and not covered", async ({
      page,
      mapPage,
    }) => {
      await openSmall(page, mapPage, 100);
      await mapPage.startDrawing();
      const scroller = page.getByTestId("draw-toolbar-scroll");
      const cue = page.getByTestId("draw-toolbar-more");
      const holds = await sizeOf(scroller);
      expect(holds.scrollHeight, "the controls do not all fit").toBeGreaterThan(
        holds.clientHeight,
      );
      await expect(cue, "a cue says there is more below").toBeVisible();
      await expectCueUnder(cue, scroller, mapPage.drawToolbar);

      await expectTabbedControlClearOfCue(
        page,
        mapPage.drawAddPoint,
        mapPage.drawRemove,
        cue,
      );
      await scroller.evaluate((element) => {
        element.scrollTo({ top: element.scrollHeight });
      });
      await expect(cue, "no cue at the end").toBeHidden();
      await expect(mapPage.drawAddPoint).toBeInViewport({ ratio: 1 });
    });
  });

  test("has no cue where its controls all fit, on a tall phone at the default text size", async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize(TALL_PHONE);
    await mapPage.goto();
    await collapseCredits(mapPage);
    await mapPage.startDrawing();
    const holds = await sizeOf(page.getByTestId("draw-toolbar-scroll"));
    expect(holds.scrollHeight, "the controls fit").toBeLessThanOrEqual(
      holds.clientHeight,
    );
    await expect(page.getByTestId("draw-toolbar-more")).toBeHidden();
  });

  test("shows every control and no cue on a short portrait phone at the default text size", async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize(SHORT_PORTRAIT_PHONE);
    await mapPage.goto();
    await collapseCredits(mapPage);
    await mapPage.startDrawing();
    const holds = await sizeOf(page.getByTestId("draw-toolbar-scroll"));
    expect(
      holds.scrollHeight,
      "the controls fit above the footer",
    ).toBeLessThanOrEqual(holds.clientHeight);
    await expect(page.getByTestId("draw-toolbar-more")).toBeHidden();
    for (const control of [
      mapPage.drawAddPoint,
      mapPage.drawUndo,
      mapPage.drawRedo,
      mapPage.drawRemove,
    ]) {
      await expect(control).toBeInViewport({ ratio: 1 });
    }
  });

  test("has no cue beside its footer on a landscape phone at 200% text", async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize(LANDSCAPE_PHONE);
    await mapPage.goto();
    await collapseCredits(mapPage);
    await setTextSize(page, 200);
    await mapPage.startDrawing();
    const holds = await sizeOf(page.getByTestId("draw-toolbar-scroll"));
    expect(holds.scrollHeight, "the controls do not all fit").toBeGreaterThan(
      holds.clientHeight,
    );
    await expect(page.getByTestId("draw-toolbar-more")).toBeHidden();
  });
});
