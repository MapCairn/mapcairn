// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type LayerDefinition,
  SAMPLE_ALERT_LAYER,
  SAMPLE_AREA_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_LINE_LAYER,
  SAMPLE_QUERY_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_VECTOR_LAYER,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  BAND_RANKS,
  bandRank,
  inStackOrder,
  insertAtTopOfBand,
  moveInStack,
  topOfBand,
} from "./layerStack";
import type { DataLayerState } from "./layerTypes";

const DEFINITIONS: readonly LayerDefinition[] = [
  SAMPLE_TILE_LAYER,
  SAMPLE_VECTOR_LAYER,
  SAMPLE_AREA_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_FEED_LAYER,
];
const BY_ID = new Map(
  [
    ...DEFINITIONS,
    SAMPLE_LINE_LAYER,
    SAMPLE_ALERT_LAYER,
    SAMPLE_QUERY_LAYER,
  ].map((definition) => [definition.id, definition]),
);

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) {
    return [[...items]];
  }
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map(
      (rest) => [item, ...rest],
    ),
  );
}

describe("bandRank", () => {
  it("ranks tiles, vector tiles, polygons and lines, heatmaps, then points, lowest first", () => {
    expect(DEFINITIONS.map(bandRank)).toEqual([0, 1, 2, 4, 5]);
  });

  it("ranks a line layer with the polygons, and a query or alert layer of points with the points", () => {
    expect(bandRank(SAMPLE_LINE_LAYER)).toBe(bandRank(SAMPLE_AREA_LAYER));
    expect(bandRank(SAMPLE_QUERY_LAYER)).toBe(bandRank(SAMPLE_FEED_LAYER));
    expect(bandRank(SAMPLE_ALERT_LAYER)).toBe(bandRank(SAMPLE_FEED_LAYER));
  });

  it("puts the affected area between polygons and heatmaps", () => {
    expect(BAND_RANKS.detail).toBeGreaterThan(bandRank(SAMPLE_AREA_LAYER));
    expect(BAND_RANKS.detail).toBeLessThan(bandRank(SAMPLE_HEATMAP_LAYER));
  });
});

describe("topOfBand", () => {
  it("is the place after the last layer of the rank or a lower one", () => {
    expect(topOfBand([0, 2, 5], 2)).toBe(2);
    expect(topOfBand([0, 2, 5], 3)).toBe(2);
    expect(topOfBand([0, 2, 5], 5)).toBe(3);
  });

  it("is the bottom when every layer is of a higher rank, and the top of an empty stack", () => {
    expect(topOfBand([2, 5], 0)).toBe(0);
    expect(topOfBand([], 3)).toBe(0);
  });

  it("goes above the topmost layer of a lower or equal rank in a stack that is not in band order", () => {
    expect(topOfBand([5, 0, 2, 5, 0], 2)).toBe(5);
  });
});

describe("insertAtTopOfBand", () => {
  it("puts a layer above the layers of its kind and below those of a higher kind", () => {
    expect(
      insertAtTopOfBand(
        [SAMPLE_TILE_LAYER.id, SAMPLE_FEED_LAYER.id],
        SAMPLE_AREA_LAYER,
        BY_ID,
      ),
    ).toEqual([
      SAMPLE_TILE_LAYER.id,
      SAMPLE_AREA_LAYER.id,
      SAMPLE_FEED_LAYER.id,
    ]);
    expect(
      insertAtTopOfBand([SAMPLE_FEED_LAYER.id], SAMPLE_ALERT_LAYER, BY_ID),
    ).toEqual([SAMPLE_FEED_LAYER.id, SAMPLE_ALERT_LAYER.id]);
  });

  it("leaves the layers already there where they are", () => {
    const stack = [SAMPLE_FEED_LAYER.id, SAMPLE_TILE_LAYER.id];
    expect(insertAtTopOfBand(stack, SAMPLE_AREA_LAYER, BY_ID)).toEqual([
      SAMPLE_FEED_LAYER.id,
      SAMPLE_TILE_LAYER.id,
      SAMPLE_AREA_LAYER.id,
    ]);
    expect(stack).toEqual([SAMPLE_FEED_LAYER.id, SAMPLE_TILE_LAYER.id]);
  });

  it("does not count an id the catalogue does not have", () => {
    expect(
      insertAtTopOfBand(
        ["gone", SAMPLE_TILE_LAYER.id],
        SAMPLE_FEED_LAYER,
        BY_ID,
      ),
    ).toEqual(["gone", SAMPLE_TILE_LAYER.id, SAMPLE_FEED_LAYER.id]);
  });

  it("keeps a stack in band order whatever order the layers are turned on in", () => {
    for (const order of permutations(DEFINITIONS)) {
      const stack = order.reduce<string[]>(
        (so_far, definition) => insertAtTopOfBand(so_far, definition, BY_ID),
        [],
      );
      expect(stack).toEqual(DEFINITIONS.map(({ id }) => id));
    }
  });
});

describe("inStackOrder", () => {
  const state = (definition: LayerDefinition, enabled = true) =>
    ({ definition, enabled }) as DataLayerState;

  it("lists the layers that are on in the order of the stack, bottom first, and no others", () => {
    const states = [
      state(SAMPLE_TILE_LAYER),
      state(SAMPLE_FEED_LAYER),
      state(SAMPLE_AREA_LAYER, false),
      state(SAMPLE_HEATMAP_LAYER),
    ];
    expect(
      inStackOrder(states, [
        SAMPLE_HEATMAP_LAYER.id,
        "gone",
        SAMPLE_AREA_LAYER.id,
        SAMPLE_TILE_LAYER.id,
      ]).map(({ definition }) => definition.id),
    ).toEqual([SAMPLE_HEATMAP_LAYER.id, SAMPLE_TILE_LAYER.id]);
  });
});

describe("moveInStack", () => {
  const stack = ["a", "b", "c"];

  it("moves a layer one place towards the top, which is later in the stack", () => {
    expect(moveInStack(stack, "a", "up")).toEqual(["b", "a", "c"]);
    expect(moveInStack(stack, "b", "up")).toEqual(["a", "c", "b"]);
  });

  it("moves a layer one place towards the bottom, which is earlier in the stack", () => {
    expect(moveInStack(stack, "c", "down")).toEqual(["a", "c", "b"]);
    expect(moveInStack(stack, "b", "down")).toEqual(["b", "a", "c"]);
  });

  it("returns null at either end and for a layer that is not in the stack", () => {
    expect(moveInStack(stack, "c", "up")).toBeNull();
    expect(moveInStack(stack, "a", "down")).toBeNull();
    expect(moveInStack(stack, "x", "up")).toBeNull();
  });

  it("leaves the stack it was given as it was", () => {
    moveInStack(stack, "a", "up");
    expect(stack).toEqual(["a", "b", "c"]);
  });
});
