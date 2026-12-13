// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { mockKindData, POINTS } from "./support/kindLayers";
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
 * Two opaque layers of one kind differ only by their place in the link. A
 * layer of a kind that used to be drawn below tiles shows the order across
 * kinds: the point layer sits above the tiles by kind, so only the link can
 * put the tiles over it.
 */

const AT_CENTRE = "map=7.00/30.00000/31.00000";

/** The side of the square of the map, in CSS pixels, that is compared. */
const PROBE = 64;

/** The most pixels of the probe that may differ between two draws of one stack. */
const SAME_PIXELS = 20;

/** The fewest pixels of the probe that a point drawn over a colour changes. */
const POINT_PIXELS = 40;

/** The fewest pixels of the probe that differ between two colours. */
const DIFFERENT_PIXELS = 3000;

test.describe("the order of layers in the link", () => {
  test.use({ reducedMotion: "reduce" });

  test.beforeEach(async ({ page }) => {
    await scriptLayers(page, [...ORDER_LAYERS, POINTS]);
    await mockOrderTiles(page);
    await mockKindData(page);
  });

  /** The centre of the map, drawn with the layers of one link. */
  const shooter = (page: Page, mapPage: MapPage) => async (layers: string) => {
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

  test("draws the last layer of the link on top", async ({ page, mapPage }) => {
    const shoot = shooter(page, mapPage);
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

  test("covers a point layer with tiles that come after it in the link, which the kind alone never did", async ({
    page,
    mapPage,
  }) => {
    const shoot = shooter(page, mapPage);
    const tilesAlone = await shoot(RED_ID);
    const tilesOverPoints = await shoot(`${POINTS.id},${RED_ID}`);
    const pointsOverTiles = await shoot(`${RED_ID},${POINTS.id}`);
    const context = page.context();
    expect(
      await differingPixels(context, tilesAlone, tilesOverPoints),
    ).toBeLessThan(SAME_PIXELS);
    await expect
      .poll(() => differingPixels(context, tilesAlone, pointsOverTiles))
      .toBeGreaterThan(POINT_PIXELS);
  });
});
