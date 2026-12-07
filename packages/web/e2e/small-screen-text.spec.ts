// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { scriptSearch } from "./support/services";
import { collapseCredits, waitForStableLayout } from "./support/states";

/*
 * A small phone (320 by 568) at 200 percent text: the search pill shows its
 * whole placeholder, the bar's icons grow with their labels, and the Draw
 * toolbar's controls take the height of their words and no more than the 48 px
 * control size demands, so more of it is in view.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

const SMALL_PHONE = { width: 320, height: 568 } as const;

/** The default size of the bar's icons, in px. */
const DEFAULT_ICON_PX = 24;

/** The size of a control that stays put as the text grows, in px. */
const FIXED_TARGET_PX = 48;

/** The size of a compact control (the shape switch) that stays put as the text grows, in px. */
const FIXED_COMPACT_TARGET_PX = 44;

/** The most a line of one button's words takes at 200%, with its padding, in px. */
const TALLEST_TEXT_BUTTON_PX = 72;

async function setTextSize(page: Page, percent: number): Promise<void> {
  await page.evaluate((value) => {
    document.documentElement.style.fontSize = `${value}%`;
  }, percent);
  await waitForStableLayout(page);
}

for (const language of [null, "af"] as const) {
  test.describe(`${language ?? "English"} at 320x568 and 200% text`, () => {
    test.use({ language });

    test("the search placeholder is shown whole", async ({ page, mapPage }) => {
      await page.setViewportSize(SMALL_PHONE);
      await mapPage.goto();
      await collapseCredits(mapPage);
      await setTextSize(page, 200);
      const room = await page
        .getByTestId("location-search-input")
        .evaluate((input: HTMLInputElement) => {
          const style = getComputedStyle(input);
          const context = document.createElement("canvas").getContext("2d");
          if (context === null) {
            throw new Error("No canvas context to measure the placeholder.");
          }
          context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          return {
            needed: context.measureText(input.placeholder).width,
            available: input.clientWidth,
          };
        });
      expect(room.needed, "the placeholder fits the input").toBeLessThanOrEqual(
        room.available,
      );
    });

    test("the Draw toolbar's controls take the height of their words and no more", async ({
      page,
      mapPage,
    }) => {
      await page.setViewportSize(SMALL_PHONE);
      await scriptSearch(page);
      await mapPage.goto();
      await collapseCredits(mapPage);
      await setTextSize(page, 200);
      await mapPage.startDrawing();
      await waitForStableLayout(page);
      for (const control of [
        mapPage.drawPrimary,
        page.getByTestId("draw-add-point"),
        page.getByTestId("draw-undo"),
      ]) {
        const box = await control.boundingBox();
        expect(
          box?.height,
          "at least the 48 px control size",
        ).toBeGreaterThanOrEqual(FIXED_TARGET_PX);
        expect(
          box?.height,
          "no taller than its words need",
        ).toBeLessThanOrEqual(TALLEST_TEXT_BUTTON_PX);
      }
      const radio = await page.getByTestId("draw-mode-line").boundingBox();
      expect(
        radio?.height,
        "the switch keeps its 44 px height",
      ).toBeGreaterThanOrEqual(FIXED_COMPACT_TARGET_PX);
      expect(
        radio?.height,
        "and no more than its words need",
      ).toBeLessThanOrEqual(TALLEST_TEXT_BUTTON_PX);
      for (const icon of [
        page.getByTestId("draw-redo"),
        page.getByTestId("draw-remove"),
      ]) {
        const box = await icon.boundingBox();
        expect(box?.width).toBeCloseTo(FIXED_TARGET_PX, 0);
        expect(box?.height).toBeCloseTo(FIXED_TARGET_PX, 0);
      }
    });
  });
}

test("the bar's icons grow with the text", async ({ page, mapPage }) => {
  await page.setViewportSize(SMALL_PHONE);
  await mapPage.goto();
  await collapseCredits(mapPage);
  const icon = page.getByTestId("tool-bar").locator("button svg").first();
  const atDefault = await icon.boundingBox();
  expect(atDefault?.width).toBeCloseTo(DEFAULT_ICON_PX, 0);
  await setTextSize(page, 200);
  const atLarge = await icon.boundingBox();
  expect(atLarge?.width).toBeCloseTo(DEFAULT_ICON_PX * 2, 0);
  expect(atLarge?.height).toBeCloseTo(DEFAULT_ICON_PX * 2, 0);
});
