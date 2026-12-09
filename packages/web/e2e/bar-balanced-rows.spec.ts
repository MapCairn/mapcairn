// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import { mockLayerProviders } from "./support/layers";
import { collapseCredits, waitForStableLayout } from "./support/states";

/*
 * With a mouse the bar's five buttons go three over two, and the two sit
 * centred under the gaps of the three, so the rows read as balanced instead of
 * the second row's buttons hanging at a quarter and three quarters of the
 * width. On a touch device the Commands button is left out (the palette is a
 * keyboard shortcut) and the four that remain share one row.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

/** How far a centre may be from its ideal place, in pixels, for sub-pixel layout. */
const CENTRE_TOLERANCE = 2;

const PHONES = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
] as const;

/** The horizontal and vertical centre of a button. */
async function centreOf(button: Locator): Promise<{ x: number; y: number }> {
  const box = await button.boundingBox();
  if (!box) {
    throw new Error("A bar button has no box.");
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test.describe("with a mouse", () => {
  test.use({ hasTouch: false, isMobile: false });

  for (const viewport of PHONES) {
    test(`the second row of the bar is centred under the gaps of the first on ${viewport.width} by ${viewport.height}`, async ({
      page,
      mapPage,
    }) => {
      await mockLayerProviders(page);
      await page.setViewportSize(viewport);
      await mapPage.goto();
      await collapseCredits(mapPage);
      await waitForStableLayout(page);

      const first = await centreOf(mapPage.mapOptionsButton);
      const second = await centreOf(mapPage.directionsButton);
      const third = await centreOf(mapPage.drawButton);
      const fourth = await centreOf(mapPage.settingsButton);
      const fifth = await centreOf(mapPage.commandsButton);

      expect(second.y, "three buttons share the first row").toBeCloseTo(
        first.y,
        0,
      );
      expect(third.y, "three buttons share the first row").toBeCloseTo(
        first.y,
        0,
      );
      expect(fifth.y, "two buttons share the second row").toBeCloseTo(
        fourth.y,
        0,
      );
      expect(fourth.y, "the second row is below the first").toBeGreaterThan(
        first.y,
      );
      expect(
        Math.abs(fourth.x - (first.x + second.x) / 2),
        "the fourth button is under the gap between the first two",
      ).toBeLessThanOrEqual(CENTRE_TOLERANCE);
      expect(
        Math.abs(fifth.x - (second.x + third.x) / 2),
        "the fifth button is under the gap between the last two",
      ).toBeLessThanOrEqual(CENTRE_TOLERANCE);
    });
  }
});

test.describe("on a touch device", () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const viewport of PHONES) {
    test(`the bar is one row of four, without Commands, on ${viewport.width} by ${viewport.height}`, async ({
      page,
      mapPage,
    }) => {
      await mockLayerProviders(page);
      await page.setViewportSize(viewport);
      await mapPage.goto();
      await collapseCredits(mapPage);
      await waitForStableLayout(page);

      const touch = await page.evaluate(
        () => matchMedia("(hover: none) and (pointer: coarse)").matches,
      );
      expect(touch, "the page sees a touch device").toBe(true);
      await expect(mapPage.commandsButton).toBeHidden();

      const first = await centreOf(mapPage.mapOptionsButton);
      for (const button of [
        mapPage.directionsButton,
        mapPage.drawButton,
        mapPage.settingsButton,
      ]) {
        const centre = await centreOf(button);
        expect(centre.y, "the four buttons share one row").toBeCloseTo(
          first.y,
          0,
        );
      }
    });
  }
});
