// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { mockLayerProviders } from "./support/layers";
import { viewportDetails } from "./support/states";

/*
 * The Layers sheet opens at its top, so the first things in it (the Map style
 * row, Map shape and Turn off all layers) are on screen, uncovered, and the first Tab
 * stops after Close land on controls a person can see.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

/**
 * The sizes read, and whether Turn off all layers is on screen as the sheet
 * opens. On a 320x568 phone the sheet opens at its half height, and the Map
 * style row and the Map shape control take most of the room it shows, so Turn
 * off all layers, the fourth Tab stop, is below the fold there: only the first
 * three stops are read at that size.
 */
const VIEWPORTS = [
  { width: 390, height: 844, turnOffShownOnOpen: true, tabStops: 4 },
  { width: 320, height: 568, turnOffShownOnOpen: false, tabStops: 3 },
  { width: 1440, height: 900, turnOffShownOnOpen: true, tabStops: 4 },
] as const;

/** The Tab stops in order from the title: Close, Map style, Map shape, Turn off all layers. */
const TAB_STOP_COUNT = 4;

/** Whether the element with focus is wholly on screen and is what a click at its centre would reach. */
function focusIsSeen(page: Page) {
  return page.evaluate(() => {
    const focused = document.activeElement;
    if (!(focused instanceof HTMLElement)) {
      return "nothing has focus";
    }
    const box = focused.getBoundingClientRect();
    const hit = document.elementFromPoint(
      (box.left + box.right) / 2,
      (box.top + box.bottom) / 2,
    );
    const label = focused.getAttribute("data-testid") ?? focused.tagName;
    if (box.top < 0 || box.bottom > innerHeight) {
      return `${label} is off screen (${Math.round(box.top)}-${Math.round(box.bottom)})`;
    }
    return hit && focused.contains(hit)
      ? "seen"
      : `${label} is covered by ${hit?.getAttribute("data-testid") ?? hit?.className}`;
  });
}

test.describe("the Layers sheet opens at its top", () => {
  for (const viewport of VIEWPORTS) {
    test(
      `starts unscrolled, with Turn off all layers uncovered and every first Tab stop seen at ${viewport.width}x${viewport.height}`,
      viewportDetails(viewport),
      async ({ page, mapPage }) => {
        await mockLayerProviders(page);
        await page.setViewportSize(viewport);
        await mapPage.goto();
        await mapPage.openLayers();

        const scrolled = await page
          .getByTestId("sheet-content")
          .evaluate((content) => {
            let node: Element | null = content;
            while (node && getComputedStyle(node).overflowY !== "auto") {
              node = node.parentElement;
            }
            return node?.scrollTop ?? -1;
          });
        expect(scrolled, "how far the sheet content is scrolled").toBe(0);
        if (viewport.turnOffShownOnOpen) {
          await expect(mapPage.turnOffAllButton).toBeInViewport({ ratio: 1 });
          const covered = await mapPage.turnOffAllButton.evaluate((button) => {
            const box = button.getBoundingClientRect();
            const hit = document.elementFromPoint(
              (box.left + box.right) / 2,
              (box.top + box.bottom) / 2,
            );
            return hit !== null && !button.contains(hit);
          });
          expect(covered, "Turn off all layers is under something else").toBe(
            false,
          );
        }

        for (let stop = 0; stop < viewport.tabStops; stop += 1) {
          await page.keyboard.press("Tab");
          expect(await focusIsSeen(page), `Tab stop ${stop + 1}`).toBe("seen");
        }
        if (viewport.tabStops === TAB_STOP_COUNT) {
          await expect(mapPage.turnOffAllButton).toBeFocused();
        }
      },
    );
  }
});
