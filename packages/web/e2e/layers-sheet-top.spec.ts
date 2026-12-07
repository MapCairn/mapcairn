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
 * off all layers is below the fold there, and the fourth Tab stop is
 * brought into sight by Tab.
 */
const VIEWPORTS = [
  { width: 390, height: 844, turnOffShownOnOpen: true },
  { width: 320, height: 568, turnOffShownOnOpen: false },
  { width: 1440, height: 900, turnOffShownOnOpen: true },
] as const;

/**
 * The Tab stops in order from the title: Close, Map style, Map shape, then the
 * first layer's control. Turn off all layers is no stop while no layer is on.
 */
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

test.describe("a control below the fold of the Layers sheet", () => {
  test("comes into sight on Tab and on Shift+Tab, at 200% text", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await mapPage.goto();
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await mapPage.openLayers();

    await page.getByTestId("sheet-title").focus();
    for (let stop = 0; stop < TAB_STOP_COUNT; stop += 1) {
      await page.keyboard.press("Tab");
      expect(await focusIsSeen(page), `Tab stop ${stop + 1}`).toBe("seen");
    }
    await expect(mapPage.turnOffAllButton).not.toBeFocused();

    // Back up the same stops.
    for (let stop = TAB_STOP_COUNT - 1; stop > 0; stop -= 1) {
      await page.keyboard.press("Shift+Tab");
      expect(await focusIsSeen(page), `Shift+Tab to stop ${stop}`).toBe("seen");
    }
  });
});

test.describe("Turn off all layers with no layer on", () => {
  test("is dimmed and out of the tab order, and says so", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await mapPage.goto();
    await mapPage.openLayers();

    await expect(mapPage.turnOffAllButton).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await expect(mapPage.turnOffAllButton).toHaveAttribute("tabindex", "-1");
    await expect(mapPage.turnOffAllButton).toContainText("0 on");
  });
});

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

        for (let stop = 0; stop < TAB_STOP_COUNT; stop += 1) {
          await page.keyboard.press("Tab");
          expect(await focusIsSeen(page), `Tab stop ${stop + 1}`).toBe("seen");
        }
        await expect(mapPage.turnOffAllButton).not.toBeFocused();
      },
    );
  }
});
