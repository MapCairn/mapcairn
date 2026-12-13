// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { differingPixels } from "./support/mltTiles";
import {
  BLUE_ID,
  mockOrderTiles,
  ORDER_LAYERS,
  RED_ID,
} from "./support/orderLayers";
import { scriptLayers } from "./support/services";

/*
 * The order of `#layers=` is the order the layers are drawn in, bottom first.
 * Two opaque layers of one kind differ only by their place in the link.
 */

const AT_CENTRE = "map=7.00/30.00000/31.00000";

/** The side of the square of the map, in CSS pixels, that is compared. */
const PROBE = 64;

/** The most pixels of the probe that may differ between two draws of one stack. */
const SAME_PIXELS = 20;

/** The fewest pixels of the probe that differ between two colours. */
const DIFFERENT_PIXELS = 3000;

test.describe("the order of layers in the link", () => {
  test.use({ reducedMotion: "reduce" });

  test.beforeEach(async ({ page }) => {
    await scriptLayers(page, ORDER_LAYERS);
    await mockOrderTiles(page);
  });

  test("draws the last layer of the link on top", async ({ page, mapPage }) => {
    const shoot = async (layers: string) => {
      await mapPage.goto(`#layers=${layers}&${AT_CENTRE}`);
      await expect
        .poll(() => mapPage.host.getAttribute("aria-busy"))
        .toBe("false");
      const box = await mapPage.host.boundingBox();
      if (!box) {
        throw new Error("The map has no box.");
      }
      return page.screenshot({
        animations: "disabled",
        clip: {
          x: box.x + box.width / 2 - PROBE / 2,
          y: box.y + box.height / 2 - PROBE / 2,
          width: PROBE,
          height: PROBE,
        },
      });
    };
    const red = await shoot(RED_ID);
    const blue = await shoot(BLUE_ID);
    const redOnTop = await shoot(`${BLUE_ID},${RED_ID}`);
    const blueOnTop = await shoot(`${RED_ID},${BLUE_ID}`);
    const context = page.context();
    await expect
      .poll(() => differingPixels(context, red, blue))
      .toBeGreaterThan(DIFFERENT_PIXELS);
    expect(await differingPixels(context, red, redOnTop)).toBeLessThan(
      SAME_PIXELS,
    );
    expect(await differingPixels(context, blue, blueOnTop)).toBeLessThan(
      SAME_PIXELS,
    );
  });
});
