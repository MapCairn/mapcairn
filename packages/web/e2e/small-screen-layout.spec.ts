// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { scriptSearch } from "./support/services";
import { collapseCredits, setTextSize } from "./support/states";

/*
 * A small phone (320 by 568) at 200 percent text, in English and Afrikaans,
 * where the chrome has the least room: the bar says that it scrolls and its
 * last button, Commands, is reached; the command palette's header, list and
 * footer share the width and height they have; the Map style row breaks no
 * word; the end stack's controls are drawn solid. In Afrikaans at the default
 * text size the Draw toolbar scrolls too, and says so.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

const SMALL_PHONE = { width: 320, height: 568 } as const;
const DESKTOP = { width: 1440, height: 900 } as const;

/** The side of the "more below" cue, in px: the `lg` spacing step. */
const CUE_PX = 24;

/** The size of a compact control that stays put as the text grows, in px. */
const COMPACT_TARGET_PX = 44;

/** A row of the palette's list is at least a control high, which is 96 px at 200%. */
const ROWS_IN_VIEW_AT_LEAST = 2.5;

/** The line of body text at 200% (15 px twice, at a line height of 1.45), in px. */
const BODY_LINE_PX = 43.5;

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
  await setTextSize(page, percent);
}

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (found === null) {
    throw new Error("The element has no box.");
  }
  return found;
}

/** The more-below cue of a scroller sits on the scroller's bottom edge, centred in the surface that holds it. */
async function expectCueInside(cue: Locator, surface: Locator): Promise<void> {
  const cueBox = await box(cue);
  const surfaceBox = await box(surface);
  expect(cueBox.width, "the cue's width").toBeCloseTo(CUE_PX, 0);
  expect(cueBox.height, "the cue's height").toBeCloseTo(CUE_PX, 0);
  expect(
    cueBox.x + cueBox.width / 2,
    "the cue is centred across its surface",
  ).toBeCloseTo(surfaceBox.x + surfaceBox.width / 2, 0);
  expect(cueBox.y, "the cue is inside the surface").toBeGreaterThanOrEqual(
    surfaceBox.y,
  );
  expect(
    cueBox.y + cueBox.height,
    "the cue is inside the surface",
  ).toBeLessThanOrEqual(surfaceBox.y + surfaceBox.height);
}

for (const language of [null, "af"] as const) {
  test.describe(`${language ?? "English"} at 320x568`, () => {
    test.use({ language });

    test("the bar says it scrolls at 200% text, and Commands is reached and opens the palette", async ({
      page,
      mapPage,
    }) => {
      await openSmall(page, mapPage, 200);
      const scroller = page.getByTestId("tool-bar-scroll");
      const cue = page.getByTestId("tool-bar-more");
      const holds = await scroller.evaluate((element) => ({
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight,
      }));
      expect(holds.scrollHeight, "all five buttons do not fit").toBeGreaterThan(
        holds.clientHeight,
      );
      await expect(mapPage.commandsButton).not.toBeInViewport({ ratio: 0.5 });
      await expect(cue, "a cue says there is more below").toBeVisible();
      await expectCueInside(cue, mapPage.toolBar);

      await scroller.evaluate((element) => {
        element.scrollTo({ top: element.scrollHeight });
      });
      await expect(mapPage.commandsButton).toBeInViewport({ ratio: 1 });
      await expect(cue, "no cue at the end").toBeHidden();
      await mapPage.commandsButton.click();
      await expect(page.getByTestId("palette")).toBeVisible();
    });

    test("the bar has no cue where all of it shows, at the default text size", async ({
      page,
      mapPage,
    }) => {
      await openSmall(page, mapPage, 100);
      await expect(mapPage.commandsButton).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId("tool-bar-more")).toBeHidden();
    });

    test("the palette's title and Close share the header at 200% text", async ({
      page,
      mapPage,
    }) => {
      await openSmall(page, mapPage, 200);
      await mapPage.commandsButton.evaluate((button) => {
        button.scrollIntoView();
      });
      await mapPage.commandsButton.click();
      const dialog = page.getByTestId("palette");
      await expect(dialog).toBeVisible();
      const edges = await dialog.evaluate((element) => {
        const heading = element.querySelector("h2");
        const close = element.querySelector('[data-testid="palette-close"]');
        const panel = heading?.parentElement;
        if (!(heading && close && panel)) {
          throw new Error("The palette's header is not drawn.");
        }
        const words = document.createRange();
        words.selectNodeContents(heading);
        return {
          titleLines: new Set(
            [...words.getClientRects()].map((rect) => Math.round(rect.top)),
          ).size,
          closeWidth: close.getBoundingClientRect().width,
          titleRight: words.getBoundingClientRect().right,
          titleLeft: words.getBoundingClientRect().left,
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
        "the title starts inside the panel",
      ).toBeGreaterThanOrEqual(edges.panelLeft);
      expect(
        edges.titleRight,
        "the title ends before Close",
      ).toBeLessThanOrEqual(edges.closeLeft);
      expect(edges.closeRight, "Close is inside the panel").toBeLessThanOrEqual(
        edges.panelRight,
      );
    });

    test("the palette gives its list the room, with no shortcut footer, at 200% text", async ({
      page,
      mapPage,
    }) => {
      await openSmall(page, mapPage, 200);
      await mapPage.commandsButton.evaluate((button) => {
        button.scrollIntoView();
      });
      await mapPage.commandsButton.click();
      await expect(page.getByTestId("palette")).toBeVisible();
      await expect(page.getByTestId("palette-footer")).toBeHidden();
      const list = await box(page.getByTestId("palette-list"));
      const row = await box(page.getByTestId("palette-option").first());
      expect(list.height / row.height, "rows in view").toBeGreaterThanOrEqual(
        ROWS_IN_VIEW_AT_LEAST,
      );
    });

    test("the Map style row keeps its label on one line and breaks no word at 200% text", async ({
      page,
      mapPage,
    }) => {
      await openSmall(page, mapPage, 200);
      await mapPage.openMapOptions();
      await mapPage.chooseBasemap("Liberty");
      const lines = await mapPage.mapStyleToggle.evaluate((summary) => {
        const spans = summary.querySelectorAll("span > span");
        const linesOf = (element: Element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const tops = new Set(
            [...range.getClientRects()].map((rect) => Math.round(rect.top)),
          );
          return tops.size;
        };
        const [label, value] = spans;
        if (!(label && value)) {
          throw new Error("The Map style row is not drawn.");
        }
        return {
          label: linesOf(label),
          value: linesOf(value),
          valueHeight: value.getBoundingClientRect().height,
          summaryRight: summary.getBoundingClientRect().right,
          caretRight: summary.querySelector("svg")?.getBoundingClientRect()
            .right,
        };
      });
      expect(lines.label, "the label's lines").toBe(1);
      expect(lines.value, "the value's lines").toBe(1);
      expect(lines.valueHeight, "the value is one line high").toBeLessThan(
        BODY_LINE_PX * 1.5,
      );
      expect(lines.caretRight).toBeLessThanOrEqual(lines.summaryRight);
    });
  });
}

test("the palette keeps its shortcut footer on a desktop screen", async ({
  page,
  mapPage,
  isMobile,
}) => {
  test.skip(isMobile, "A touch screen has no footer.");
  await page.setViewportSize(DESKTOP);
  await mapPage.goto();
  await mapPage.commandsButton.click();
  await expect(page.getByTestId("palette-footer")).toBeVisible();
});

test("the end stack's controls are solid while it scrolls, with a sheet open at 200% text", async ({
  page,
  mapPage,
}) => {
  await openSmall(page, mapPage, 200);
  await mapPage.openLayers();
  const stack = page.getByTestId("end-stack");
  await expect(stack, "the stack is cut short").not.toHaveAttribute(
    "data-scroll-more",
    "none",
  );
  const masks = await mapPage.locateButton.evaluate((button) => {
    const found: string[] = [];
    for (
      let node: Element | null = button;
      node !== null;
      node = node.parentElement
    ) {
      const style = getComputedStyle(node);
      if (style.maskImage !== "none" || style.webkitMaskImage !== "none") {
        found.push(node.tagName);
      }
    }
    return found;
  });
  expect(masks, "no ancestor of Locate me fades it out").toEqual([]);
});

test.describe("Afrikaans at the default text size", () => {
  test.use({ language: "af" });

  test("the Draw toolbar says it scrolls, and Add point is reached and not covered", async ({
    page,
    mapPage,
  }) => {
    await openSmall(page, mapPage, 100);
    await mapPage.startDrawing();
    const scroller = page.getByTestId("draw-toolbar-scroll");
    const cue = page.getByTestId("draw-toolbar-more");
    const holds = await scroller.evaluate((element) => ({
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    }));
    expect(holds.scrollHeight, "the controls do not all fit").toBeGreaterThan(
      holds.clientHeight,
    );
    await expect(cue, "a cue says there is more below").toBeVisible();
    await expectCueInside(cue, mapPage.drawToolbar);

    await scroller.evaluate((element) => {
      element.scrollTo({ top: element.scrollHeight });
    });
    await expect(cue, "no cue at the end").toBeHidden();
    await expect(mapPage.drawAddPoint).toBeInViewport({ ratio: 1 });
    const covered = await mapPage.drawAddPoint.evaluate((button) => {
      const rect = button.getBoundingClientRect();
      const hit = document.elementFromPoint(
        (rect.left + rect.right) / 2,
        (rect.top + rect.bottom) / 2,
      );
      return !(hit && button.contains(hit));
    });
    expect(covered, "Add point is under nothing").toBe(false);
  });
});
