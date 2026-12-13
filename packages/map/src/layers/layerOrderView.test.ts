// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FakeMessageCatalogue,
  SAMPLE_AREA_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { layerOrderView } from "./layerOrderView";
import { layerOf } from "./layersTestUtils";

const messages = new FakeMessageCatalogue({
  overrides: {
    "layers.order.title": "K-title",
    "layers.order.up": "K-up {name}",
    "layers.order.down": "K-down {name}",
  },
});

describe("layerOrderView", () => {
  it("has no list while fewer than two layers are on", () => {
    expect(layerOrderView([], messages)).toBeNull();
    expect(layerOrderView([layerOf(SAMPLE_TILE_LAYER)], messages)).toBeNull();
  });

  it("lists the layers in the order it is given, top first, each with Move up and Move down named for the layer", () => {
    const view = layerOrderView(
      [
        layerOf(SAMPLE_FEED_LAYER),
        layerOf(SAMPLE_AREA_LAYER),
        layerOf(SAMPLE_TILE_LAYER),
      ],
      messages,
    );

    expect(view?.title).toBe("K-title");
    expect(view?.rows.map(({ id }) => id)).toEqual([
      SAMPLE_FEED_LAYER.id,
      SAMPLE_AREA_LAYER.id,
      SAMPLE_TILE_LAYER.id,
    ]);
    expect(view?.rows[1]).toEqual({
      id: SAMPLE_AREA_LAYER.id,
      name: SAMPLE_AREA_LAYER.name,
      up: { label: `K-up ${SAMPLE_AREA_LAYER.name}`, disabled: false },
      down: { label: `K-down ${SAMPLE_AREA_LAYER.name}`, disabled: false },
    });
  });

  it("disables Move up on the top row and Move down on the bottom row, and nothing else", () => {
    const view = layerOrderView(
      [
        layerOf(SAMPLE_FEED_LAYER),
        layerOf(SAMPLE_AREA_LAYER),
        layerOf(SAMPLE_TILE_LAYER),
      ],
      messages,
    );

    expect(
      view?.rows.map(({ up, down }) => [up.disabled, down.disabled]),
    ).toEqual([
      [true, false],
      [false, false],
      [false, true],
    ]);
  });
});
