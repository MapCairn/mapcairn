// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LayerDefinition } from "@mapcairn/core";
import { expect, test } from "./fixtures";
import { mockKindData, POINTS } from "./support/kindLayers";
import {
  answerTiles,
  differingPixels,
  MVT_TILE,
  vectorLayer,
} from "./support/mltTiles";
import {
  centerShooter,
  mockOrderTiles,
  ORDER_LAYERS,
  RED_ID,
} from "./support/orderLayers";
import { scriptLayers } from "./support/services";

/*
 * An `opacity` control makes a layer see-through whatever its kind. A point
 * layer and a vector tile layer declare one here, which they could not draw
 * before, and a link sets it: the same layer drawn at a low opacity differs
 * from the one drawn at full opacity.
 */

/** The fewest pixels of the probe that a faded point changes. */
const POINT_PIXELS = 40;

/** The fewest pixels of the probe that a faded area changes. */
const AREA_PIXELS = 1000;

const FAINT = "0.2";

const VECTOR_ID = "kind-vector-faded";

function fadeable(definition: LayerDefinition): LayerDefinition {
  return {
    ...definition,
    controls: [
      { kind: "opacity", id: "opacity", label: "Opacity", default: 1 },
    ],
  };
}

test.describe("the opacity of a layer of any kind", () => {
  test.use({ reducedMotion: "reduce" });

  test.beforeEach(async ({ page }) => {
    await scriptLayers(page, [
      ...ORDER_LAYERS,
      fadeable(POINTS),
      fadeable(vectorLayer(VECTOR_ID, "mvt")),
    ]);
    await mockOrderTiles(page);
    await mockKindData(page);
    await answerTiles(page, { body: MVT_TILE });
  });

  test("fades a point layer over tiles", async ({ page, mapPage }) => {
    const shoot = centerShooter(page, mapPage);
    const link = `${RED_ID},${POINTS.id}`;
    const full = await shoot(link);
    const faded = await shoot(`${link}&${POINTS.id}.opacity=${FAINT}`);
    await expect
      .poll(() => differingPixels(page.context(), full, faded))
      .toBeGreaterThan(POINT_PIXELS);
  });

  test("fades a vector tile layer", async ({ page, mapPage }) => {
    const shoot = centerShooter(page, mapPage);
    const full = await shoot(VECTOR_ID);
    const faded = await shoot(`${VECTOR_ID}&${VECTOR_ID}.opacity=${FAINT}`);
    await expect
      .poll(() => differingPixels(page.context(), full, faded))
      .toBeGreaterThan(AREA_PIXELS);
  });
});
