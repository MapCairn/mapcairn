// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  DEFAULT_HEATMAP_OPACITY,
  FakeMapAdapter,
  FakeMessageCatalogue,
  type LayerDefinition,
  type LayerFeature,
  type MapAdapter,
  SAMPLE_ALERT_LAYER,
  SAMPLE_AREA_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_VECTOR_LAYER,
  sampleArea,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import {
  clearDrawn,
  DETAIL_LAYER_ID,
  type DrawContext,
  type DrawnLayers,
  drawLayers,
} from "./layerDrawing";
import type { DataLayerState, DetailState } from "./layerTypes";

const NOW = Date.UTC(2026, 10, 9, 12);
const POINTS = [samplePoint("a"), samplePoint("b", {}, [18.5, -33.8])];
const AREAS = [sampleArea("x", { density: 4 })];

function context(overrides: Partial<DrawContext> = {}): DrawContext {
  return {
    now: () => NOW,
    formatters: createFormatterRegistry(),
    catalogue: new FakeMessageCatalogue(),
    refreshes: {},
    ...overrides,
  };
}

function layer(
  definition: LayerDefinition,
  overrides: Partial<DataLayerState> = {},
): DataLayerState {
  return {
    definition,
    enabled: true,
    controls: {},
    status: { kind: "on" },
    features: [],
    sortId: "",
    sorted: [],
    ...overrides,
  };
}

function adapterWithSpies() {
  const adapter = new FakeMapAdapter();
  return {
    adapter,
    feature: vi.spyOn(adapter, "setFeatureLayer"),
    styled: vi.spyOn(adapter, "setStyledShapes"),
    heatmap: vi.spyOn(adapter, "setHeatmapLayer"),
    vector: vi.spyOn(adapter, "setVectorLayer"),
    tile: vi.spyOn(adapter, "setTileLayer"),
    shape: vi.spyOn(adapter, "setShapeLayer"),
    remove: vi.spyOn(adapter, "removeLayer"),
    order: vi.spyOn(adapter, "setLayerOrder"),
    opacity: vi.spyOn(adapter, "setLayerOpacity"),
  };
}

const NOTHING: DrawnLayers = new Map();

function shown(
  layerId: string,
  shapes: readonly LayerFeature[],
  status: DetailState["status"] = "shown",
): DetailState {
  return { layerId, featureId: "a", status, shapes };
}

describe("drawLayers: feed layers", () => {
  it("hands a point layer's features to the adapter once, and again only when they are other features", () => {
    const spies = adapterWithSpies();
    const state = layer(SAMPLE_FEED_LAYER, { features: POINTS });
    const first = drawLayers(spies.adapter, [state], null, NOTHING, context());
    expect(spies.feature).toHaveBeenCalledTimes(1);
    expect(first.get(SAMPLE_FEED_LAYER.id)?.features).toBe(POINTS);

    drawLayers(spies.adapter, [state], null, first, context());
    expect(spies.feature).toHaveBeenCalledTimes(1);

    const reloaded = layer(SAMPLE_FEED_LAYER, { features: [...POINTS] });
    drawLayers(spies.adapter, [reloaded], null, first, context());
    expect(spies.feature).toHaveBeenCalledTimes(2);
  });

  it("draws nothing for a feed with no features, and forgets it", () => {
    const spies = adapterWithSpies();
    const drawn = drawLayers(
      spies.adapter,
      [layer(SAMPLE_FEED_LAYER)],
      null,
      NOTHING,
      context(),
    );
    expect(spies.feature).not.toHaveBeenCalled();
    expect(drawn.size).toBe(0);
  });

  it("draws a layer again when its definition is another object, whatever its features", () => {
    const spies = adapterWithSpies();
    const first = drawLayers(
      spies.adapter,
      [layer(SAMPLE_FEED_LAYER, { features: POINTS })],
      null,
      NOTHING,
      context(),
    );
    const replaced = { ...SAMPLE_FEED_LAYER };
    drawLayers(
      spies.adapter,
      [layer(replaced, { features: POINTS })],
      null,
      first,
      context(),
    );
    expect(spies.feature).toHaveBeenCalledTimes(2);
  });

  it("writes a shape layer's labels again for another message catalogue, but not a point layer's", () => {
    const spies = adapterWithSpies();
    const english = context();
    const shapes = layer(SAMPLE_AREA_LAYER, { features: AREAS });
    const points = layer(SAMPLE_FEED_LAYER, { features: POINTS });
    const first = drawLayers(
      spies.adapter,
      [shapes, points],
      null,
      NOTHING,
      english,
    );
    expect(first.get(SAMPLE_AREA_LAYER.id)?.catalogue).toBe(english.catalogue);
    expect(first.get(SAMPLE_FEED_LAYER.id)?.catalogue).toBeUndefined();

    drawLayers(spies.adapter, [shapes, points], null, first, english);
    expect(spies.styled).toHaveBeenCalledTimes(1);

    const afrikaans = context({ catalogue: new FakeMessageCatalogue() });
    drawLayers(spies.adapter, [shapes, points], null, first, afrikaans);
    expect(spies.styled).toHaveBeenCalledTimes(2);
    expect(spies.feature).toHaveBeenCalledTimes(1);
  });
});

describe("drawLayers: heatmap layers", () => {
  it("draws when the features or the controls are other objects, and not otherwise", () => {
    const spies = adapterWithSpies();
    const controls = { radius: "16" };
    const state = layer(SAMPLE_HEATMAP_LAYER, { features: POINTS, controls });
    const first = drawLayers(spies.adapter, [state], null, NOTHING, context());
    drawLayers(spies.adapter, [state], null, first, context());
    expect(spies.heatmap).toHaveBeenCalledTimes(1);

    drawLayers(
      spies.adapter,
      [
        layer(SAMPLE_HEATMAP_LAYER, {
          features: POINTS,
          controls: { ...controls },
        }),
      ],
      null,
      first,
      context(),
    );
    expect(spies.heatmap).toHaveBeenCalledTimes(2);

    drawLayers(
      spies.adapter,
      [layer(SAMPLE_HEATMAP_LAYER, { features: [...POINTS], controls })],
      null,
      first,
      context(),
    );
    expect(spies.heatmap).toHaveBeenCalledTimes(3);
  });

  it("draws nothing while the heatmap has no features", () => {
    const spies = adapterWithSpies();
    const drawn = drawLayers(
      spies.adapter,
      [layer(SAMPLE_HEATMAP_LAYER)],
      null,
      NOTHING,
      context(),
    );
    expect(spies.heatmap).not.toHaveBeenCalled();
    expect(drawn.size).toBe(0);
  });
});

describe("drawLayers: vector tile layers", () => {
  it("draws the layer and one heatmap for each heatmap source layer, again only when the controls change", () => {
    const spies = adapterWithSpies();
    const controls = {};
    const state = layer(SAMPLE_VECTOR_LAYER, { controls });
    const first = drawLayers(spies.adapter, [state], null, NOTHING, context());
    expect([...first.keys()]).toEqual([
      SAMPLE_VECTOR_LAYER.id,
      `${SAMPLE_VECTOR_LAYER.id}:heatmap:2`,
    ]);
    expect(spies.vector).toHaveBeenCalledTimes(1);
    expect(spies.heatmap).toHaveBeenCalledTimes(1);

    drawLayers(spies.adapter, [state], null, first, context());
    expect(spies.vector).toHaveBeenCalledTimes(1);
    expect(spies.heatmap).toHaveBeenCalledTimes(1);

    drawLayers(
      spies.adapter,
      [layer(SAMPLE_VECTOR_LAYER, { controls: {} })],
      null,
      first,
      context(),
    );
    expect(spies.vector).toHaveBeenCalledTimes(2);
    expect(spies.heatmap).toHaveBeenCalledTimes(2);
  });
});

describe("drawLayers: a refresh", () => {
  const refreshed = (adapter: FakeMapAdapter) => adapter.refreshedLayers();

  it("asks the adapter to request a tile layer's tiles again once for each refresh, and does not redraw its source", () => {
    const spies = adapterWithSpies();
    const state = layer(SAMPLE_TILE_LAYER);
    const first = drawLayers(spies.adapter, [state], null, NOTHING, context());
    const again = drawLayers(spies.adapter, [state], null, first, context());
    expect(refreshed(spies.adapter)).toEqual([]);
    const once = drawLayers(
      spies.adapter,
      [state],
      null,
      again,
      context({ refreshes: { [SAMPLE_TILE_LAYER.id]: 1 } }),
    );
    drawLayers(
      spies.adapter,
      [state],
      null,
      once,
      context({ refreshes: { [SAMPLE_TILE_LAYER.id]: 1 } }),
    );
    expect(refreshed(spies.adapter)).toEqual([SAMPLE_TILE_LAYER.id]);
    expect(spies.tile).toHaveBeenCalledTimes(1);
  });

  it("asks for a refresh that was made while the layer was off, once the layer is first drawn", () => {
    const spies = adapterWithSpies();
    const state = layer(SAMPLE_TILE_LAYER);
    const first = drawLayers(
      spies.adapter,
      [state],
      null,
      NOTHING,
      context({ refreshes: { [SAMPLE_TILE_LAYER.id]: 3 } }),
    );
    expect(refreshed(spies.adapter)).toEqual([SAMPLE_TILE_LAYER.id]);
    drawLayers(
      spies.adapter,
      [state],
      null,
      first,
      context({ refreshes: { [SAMPLE_TILE_LAYER.id]: 3 } }),
    );
    expect(refreshed(spies.adapter)).toEqual([SAMPLE_TILE_LAYER.id]);
  });

  it("asks for no refresh for a layer that was never refreshed", () => {
    const spies = adapterWithSpies();
    drawLayers(
      spies.adapter,
      [layer(SAMPLE_TILE_LAYER)],
      null,
      NOTHING,
      context(),
    );
    expect(refreshed(spies.adapter)).toEqual([]);
  });

  it("refreshes a vector tile layer and the heatmaps it draws from the same tiles", () => {
    const spies = adapterWithSpies();
    const state = layer(SAMPLE_VECTOR_LAYER, { controls: {} });
    const first = drawLayers(spies.adapter, [state], null, NOTHING, context());
    drawLayers(
      spies.adapter,
      [state],
      null,
      first,
      context({ refreshes: { [SAMPLE_VECTOR_LAYER.id]: 1 } }),
    );
    expect(refreshed(spies.adapter)).toEqual([
      SAMPLE_VECTOR_LAYER.id,
      `${SAMPLE_VECTOR_LAYER.id}:heatmap:2`,
    ]);
    expect(spies.vector).toHaveBeenCalledTimes(1);
  });

  it("does nothing for an adapter that has no refreshLayer", () => {
    const spies = adapterWithSpies();
    const bare = Object.assign(spies.adapter, { refreshLayer: undefined });
    const state = layer(SAMPLE_TILE_LAYER);
    const first = drawLayers(bare, [state], null, NOTHING, context());
    expect(() =>
      drawLayers(
        bare,
        [state],
        null,
        first,
        context({ refreshes: { [SAMPLE_TILE_LAYER.id]: 1 } }),
      ),
    ).not.toThrow();
  });

  it("does not ask for the refresh of a feed layer: its features are loaded again instead", () => {
    const spies = adapterWithSpies();
    const state = layer(SAMPLE_FEED_LAYER, { features: POINTS });
    const first = drawLayers(spies.adapter, [state], null, NOTHING, context());
    drawLayers(
      spies.adapter,
      [state],
      null,
      first,
      context({ refreshes: { [SAMPLE_FEED_LAYER.id]: 1 } }),
    );
    expect(refreshed(spies.adapter)).toEqual([]);
  });
});

describe("drawLayers: tile layers", () => {
  it("hands over the tiles once, and again only when the date changes", () => {
    const spies = adapterWithSpies();
    const dated = (controls: Record<string, string>) =>
      layer(SAMPLE_TILE_LAYER, { controls });
    const first = drawLayers(
      spies.adapter,
      [dated({ date: "2026-11-01", opacity: "0.5" })],
      null,
      NOTHING,
      context(),
    );
    expect(spies.tile).toHaveBeenCalledTimes(1);
    expect(spies.tile.mock.calls[0]?.[1]).not.toHaveProperty("opacity");

    drawLayers(
      spies.adapter,
      [dated({ date: "2026-11-01", opacity: "0.5" })],
      null,
      first,
      context(),
    );
    expect(spies.tile).toHaveBeenCalledTimes(1);

    drawLayers(
      spies.adapter,
      [dated({ date: "2026-11-02", opacity: "0.5" })],
      null,
      first,
      context(),
    );
    expect(spies.tile).toHaveBeenCalledTimes(2);

    drawLayers(
      spies.adapter,
      [dated({ date: "2026-11-01", opacity: "0.8" })],
      null,
      first,
      context(),
    );
    expect(spies.tile).toHaveBeenCalledTimes(2);
  });
});

describe("drawLayers: opacity", () => {
  const withOpacity = <D extends LayerDefinition>(definition: D): D => ({
    ...definition,
    controls: [
      ...definition.controls.filter((control) => control.kind !== "opacity"),
      { kind: "opacity", id: "opacity", label: "Opacity", default: 1 },
    ],
  });
  const faded = (value: string) => ({ opacity: value });

  it("sets the opacity of a tile layer once, and again only when it changes", () => {
    const spies = adapterWithSpies();
    const state = (value: string) =>
      layer(SAMPLE_TILE_LAYER, { controls: faded(value) });
    const first = drawLayers(
      spies.adapter,
      [state("0.5")],
      null,
      NOTHING,
      context(),
    );
    expect(spies.opacity.mock.calls).toEqual([[SAMPLE_TILE_LAYER.id, 0.5]]);
    const same = drawLayers(
      spies.adapter,
      [state("0.5")],
      null,
      first,
      context(),
    );
    expect(spies.opacity).toHaveBeenCalledTimes(1);
    drawLayers(spies.adapter, [state("0.8")], null, same, context());
    expect(spies.opacity.mock.calls.at(-1)).toEqual([
      SAMPLE_TILE_LAYER.id,
      0.8,
    ]);
    expect(spies.tile).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a feed layer", withOpacity(SAMPLE_FEED_LAYER), { features: POINTS }],
    ["an area layer", withOpacity(SAMPLE_AREA_LAYER), { features: AREAS }],
    ["a vector tile layer", withOpacity(SAMPLE_VECTOR_LAYER), {}],
  ])("sets the opacity of %s", (_name, definition, state) => {
    const spies = adapterWithSpies();
    drawLayers(
      spies.adapter,
      [layer(definition, { ...state, controls: faded("0.4") })],
      null,
      NOTHING,
      context(),
    );
    expect(spies.opacity.mock.calls[0]).toEqual([definition.id, 0.4]);
    expect(spies.adapter.opacityOf(definition.id)).toBe(0.4);
  });

  it("sets the opacity of each heatmap a vector tile layer draws, and of the layer", () => {
    const spies = adapterWithSpies();
    drawLayers(
      spies.adapter,
      [layer(withOpacity(SAMPLE_VECTOR_LAYER), { controls: faded("0.4") })],
      null,
      NOTHING,
      context(),
    );
    expect(spies.opacity.mock.calls).toEqual([
      [SAMPLE_VECTOR_LAYER.id, 0.4],
      [`${SAMPLE_VECTOR_LAYER.id}:heatmap:2`, 0.4],
    ]);
  });

  it("asks for nothing for a layer with no opacity control, which is drawn opaque", () => {
    const spies = adapterWithSpies();
    drawLayers(
      spies.adapter,
      [
        layer(SAMPLE_FEED_LAYER, { features: POINTS }),
        layer(SAMPLE_AREA_LAYER, { features: AREAS }),
      ],
      null,
      NOTHING,
      context(),
    );
    expect(spies.opacity).not.toHaveBeenCalled();
  });

  it("draws a heatmap with no opacity control at its default opacity", () => {
    const spies = adapterWithSpies();
    const noControl = {
      ...SAMPLE_HEATMAP_LAYER,
      controls: SAMPLE_HEATMAP_LAYER.controls.filter(
        (control) => control.kind !== "opacity",
      ),
    };
    drawLayers(
      spies.adapter,
      [layer(noControl, { features: POINTS })],
      null,
      NOTHING,
      context(),
    );
    expect(spies.opacity.mock.calls).toEqual([
      [SAMPLE_HEATMAP_LAYER.id, DEFAULT_HEATMAP_OPACITY],
    ]);
  });

  it("sets it again for a layer drawn again after it was removed, because the adapter forgot it", () => {
    const spies = adapterWithSpies();
    const on = layer(SAMPLE_TILE_LAYER, { controls: faded("0.5") });
    const first = drawLayers(spies.adapter, [on], null, NOTHING, context());
    const off = drawLayers(spies.adapter, [], null, first, context());
    drawLayers(spies.adapter, [on], null, off, context());
    expect(spies.opacity).toHaveBeenCalledTimes(2);
  });

  it("uses full opacity when the value is not a number", () => {
    const spies = adapterWithSpies();
    drawLayers(
      spies.adapter,
      [layer(SAMPLE_TILE_LAYER, { controls: faded("faint") })],
      null,
      NOTHING,
      context(),
    );
    expect(spies.opacity).not.toHaveBeenCalled();
  });

  it("draws every layer opaque on an adapter without setLayerOpacity", () => {
    const bare: MapAdapter = new FakeMapAdapter();
    bare.setLayerOpacity = undefined;
    expect(() =>
      drawLayers(
        bare,
        [layer(SAMPLE_TILE_LAYER, { controls: faded("0.5") })],
        null,
        NOTHING,
        context(),
      ),
    ).not.toThrow();
  });
});

describe("drawLayers: a definition that is another object, with the same features and controls", () => {
  it("draws a heatmap again", () => {
    const spies = adapterWithSpies();
    const controls = { radius: "16" };
    const first = drawLayers(
      spies.adapter,
      [layer(SAMPLE_HEATMAP_LAYER, { features: POINTS, controls })],
      null,
      NOTHING,
      context(),
    );
    drawLayers(
      spies.adapter,
      [layer({ ...SAMPLE_HEATMAP_LAYER }, { features: POINTS, controls })],
      null,
      first,
      context(),
    );
    expect(spies.heatmap).toHaveBeenCalledTimes(2);
  });

  it("draws a vector tile layer and its heatmap source layer again", () => {
    const spies = adapterWithSpies();
    const controls = {};
    const first = drawLayers(
      spies.adapter,
      [layer(SAMPLE_VECTOR_LAYER, { controls })],
      null,
      NOTHING,
      context(),
    );
    drawLayers(
      spies.adapter,
      [layer({ ...SAMPLE_VECTOR_LAYER }, { controls })],
      null,
      first,
      context(),
    );
    expect(spies.vector).toHaveBeenCalledTimes(2);
    expect(spies.heatmap).toHaveBeenCalledTimes(2);
    expect(spies.heatmap.mock.calls[1]?.[0]).toBe(
      `${SAMPLE_VECTOR_LAYER.id}:heatmap:2`,
    );
  });

  it("draws a tile layer again", () => {
    const spies = adapterWithSpies();
    const controls = { date: "2026-11-01" };
    const first = drawLayers(
      spies.adapter,
      [layer(SAMPLE_TILE_LAYER, { controls })],
      null,
      NOTHING,
      context(),
    );
    drawLayers(
      spies.adapter,
      [layer({ ...SAMPLE_TILE_LAYER }, { controls })],
      null,
      first,
      context(),
    );
    expect(spies.tile).toHaveBeenCalledTimes(2);
  });
});

describe("drawLayers: what leaves the map", () => {
  it("skips a layer that is off and removes one that is no longer drawn", () => {
    const spies = adapterWithSpies();
    const on = layer(SAMPLE_FEED_LAYER, { features: POINTS });
    const first = drawLayers(spies.adapter, [on], null, NOTHING, context());
    const off = layer(SAMPLE_FEED_LAYER, { enabled: false, features: POINTS });
    const next = drawLayers(spies.adapter, [off], null, first, context());
    expect(spies.remove).toHaveBeenCalledExactlyOnceWith(SAMPLE_FEED_LAYER.id);
    expect(next.size).toBe(0);
  });
});

describe("drawLayers: the affected area", () => {
  const alerts = layer(SAMPLE_ALERT_LAYER, { features: POINTS });
  const AREA = [sampleArea("zone")];

  it("draws a shown area once, in the colour of the layer's detail", () => {
    const spies = adapterWithSpies();
    const first = drawLayers(
      spies.adapter,
      [alerts],
      shown(SAMPLE_ALERT_LAYER.id, AREA),
      NOTHING,
      context(),
    );
    expect(spies.shape).toHaveBeenCalledTimes(1);
    expect(spies.shape.mock.calls[0]?.[0]).toBe(DETAIL_LAYER_ID);
    expect(first.get(DETAIL_LAYER_ID)).toMatchObject({ features: AREA });

    drawLayers(
      spies.adapter,
      [alerts],
      shown(SAMPLE_ALERT_LAYER.id, AREA),
      first,
      context(),
    );
    expect(spies.shape).toHaveBeenCalledTimes(1);
    expect(spies.remove).not.toHaveBeenCalled();

    drawLayers(
      spies.adapter,
      [alerts],
      shown(SAMPLE_ALERT_LAYER.id, [...AREA]),
      first,
      context(),
    );
    expect(spies.shape).toHaveBeenCalledTimes(2);
  });

  it("removes the area when it stops being shown, and not before", () => {
    const spies = adapterWithSpies();
    const first = drawLayers(
      spies.adapter,
      [alerts],
      shown(SAMPLE_ALERT_LAYER.id, AREA),
      NOTHING,
      context(),
    );
    const next = drawLayers(
      spies.adapter,
      [alerts],
      shown(SAMPLE_ALERT_LAYER.id, [], "loading"),
      first,
      context(),
    );
    expect(spies.remove).toHaveBeenCalledExactlyOnceWith(DETAIL_LAYER_ID);
    expect(next.has(DETAIL_LAYER_ID)).toBe(false);

    drawLayers(spies.adapter, [alerts], null, next, context());
    expect(spies.remove).toHaveBeenCalledTimes(1);
  });

  it("draws no area for a layer whose definition has no detail source", () => {
    const spies = adapterWithSpies();
    const plain = layer(SAMPLE_FEED_LAYER, { features: POINTS });
    const drawn = drawLayers(
      spies.adapter,
      [plain],
      shown(SAMPLE_FEED_LAYER.id, AREA),
      NOTHING,
      context(),
    );
    expect(spies.shape).not.toHaveBeenCalled();
    expect(drawn.has(DETAIL_LAYER_ID)).toBe(false);
  });

  it("draws no area for a layer that is not in the list", () => {
    const spies = adapterWithSpies();
    const drawn = drawLayers(
      spies.adapter,
      [alerts],
      shown("gone", AREA),
      NOTHING,
      context(),
    );
    expect(spies.shape).not.toHaveBeenCalled();
    expect(drawn.has(DETAIL_LAYER_ID)).toBe(false);
  });

  it("draws the area again when the layer's definition is another object", () => {
    const spies = adapterWithSpies();
    const first = drawLayers(
      spies.adapter,
      [alerts],
      shown(SAMPLE_ALERT_LAYER.id, AREA),
      NOTHING,
      context(),
    );
    const replaced = layer({ ...SAMPLE_ALERT_LAYER }, { features: POINTS });
    drawLayers(
      spies.adapter,
      [replaced],
      shown(SAMPLE_ALERT_LAYER.id, AREA),
      first,
      context(),
    );
    expect(spies.shape).toHaveBeenCalledTimes(2);
  });
});

describe("drawLayers: the order of the layers", () => {
  const tiles = layer(SAMPLE_TILE_LAYER);
  const points = layer(SAMPLE_FEED_LAYER, { features: POINTS });
  const areas = layer(SAMPLE_AREA_LAYER, { features: AREAS });
  const alerts = layer(SAMPLE_ALERT_LAYER, { features: POINTS });

  it("hands the adapter the stack, bottom first, as the layers are given", () => {
    const spies = adapterWithSpies();
    const drawn = drawLayers(
      spies.adapter,
      [points, tiles, areas],
      null,
      NOTHING,
      context(),
    );
    const expected = [
      SAMPLE_FEED_LAYER.id,
      SAMPLE_TILE_LAYER.id,
      SAMPLE_AREA_LAYER.id,
    ];
    expect(spies.order).toHaveBeenCalledExactlyOnceWith(expected);
    expect([...drawn.keys()]).toEqual(expected);
    expect(spies.adapter.drawnLayers().map(({ id }) => id)).toEqual(expected);
  });

  it("sets the order again only when it changed, so a redraw with nothing new asks nothing", () => {
    const spies = adapterWithSpies();
    const first = drawLayers(
      spies.adapter,
      [points, tiles],
      null,
      NOTHING,
      context(),
    );
    const again = drawLayers(
      spies.adapter,
      [points, tiles],
      null,
      first,
      context(),
    );
    expect(spies.order).toHaveBeenCalledTimes(1);
    drawLayers(spies.adapter, [tiles, points], null, again, context());
    expect(spies.order).toHaveBeenCalledTimes(2);
    expect(spies.order).toHaveBeenLastCalledWith([
      SAMPLE_TILE_LAYER.id,
      SAMPLE_FEED_LAYER.id,
    ]);
  });

  it("keeps the order when a layer is drawn again from another definition", () => {
    const spies = adapterWithSpies();
    const first = drawLayers(
      spies.adapter,
      [points, tiles],
      null,
      NOTHING,
      context(),
    );
    drawLayers(
      spies.adapter,
      [points, layer({ ...SAMPLE_TILE_LAYER })],
      null,
      first,
      context(),
    );
    expect(spies.order).toHaveBeenCalledTimes(1);
    expect(spies.adapter.drawnLayers().map(({ id }) => id)).toEqual([
      SAMPLE_FEED_LAYER.id,
      SAMPLE_TILE_LAYER.id,
    ]);
  });

  it("names a layer's own map id and the ids of its heatmaps together, and no layer that draws nothing", () => {
    const spies = adapterWithSpies();
    const empty = layer(SAMPLE_ALERT_LAYER);
    drawLayers(
      spies.adapter,
      [layer(SAMPLE_VECTOR_LAYER), empty, points],
      null,
      NOTHING,
      context(),
    );
    expect(spies.order).toHaveBeenCalledExactlyOnceWith([
      SAMPLE_VECTOR_LAYER.id,
      `${SAMPLE_VECTOR_LAYER.id}:heatmap:2`,
      SAMPLE_FEED_LAYER.id,
    ]);
  });

  it("puts the affected area at the top of its band: above polygons and lines, below heatmaps and points", () => {
    const spies = adapterWithSpies();
    const heat = layer(SAMPLE_HEATMAP_LAYER, { features: POINTS });
    drawLayers(
      spies.adapter,
      [tiles, areas, heat, alerts],
      shown(SAMPLE_ALERT_LAYER.id, [sampleArea("zone")]),
      NOTHING,
      context(),
    );
    expect(spies.order).toHaveBeenCalledExactlyOnceWith([
      SAMPLE_TILE_LAYER.id,
      SAMPLE_AREA_LAYER.id,
      DETAIL_LAYER_ID,
      SAMPLE_HEATMAP_LAYER.id,
      SAMPLE_ALERT_LAYER.id,
    ]);
  });

  it("puts the affected area at the bottom when only layers of a higher band are on", () => {
    const spies = adapterWithSpies();
    drawLayers(
      spies.adapter,
      [alerts],
      shown(SAMPLE_ALERT_LAYER.id, [sampleArea("zone")]),
      NOTHING,
      context(),
    );
    expect(spies.order).toHaveBeenCalledExactlyOnceWith([
      DETAIL_LAYER_ID,
      SAMPLE_ALERT_LAYER.id,
    ]);
  });

  it("calls the adapter for the order again when a layer leaves, and with an empty list when none is left", () => {
    const spies = adapterWithSpies();
    const first = drawLayers(
      spies.adapter,
      [points, tiles],
      null,
      NOTHING,
      context(),
    );
    const one = drawLayers(spies.adapter, [points], null, first, context());
    expect(spies.order).toHaveBeenLastCalledWith([SAMPLE_FEED_LAYER.id]);
    drawLayers(spies.adapter, [], null, one, context());
    expect(spies.order).toHaveBeenLastCalledWith([]);
  });

  it("asks nothing of an adapter that has no setLayerOrder", () => {
    const spies = adapterWithSpies();
    const bare = Object.assign(spies.adapter, { setLayerOrder: undefined });
    expect(() =>
      drawLayers(bare, [points, tiles], null, NOTHING, context()),
    ).not.toThrow();
  });
});

describe("clearDrawn", () => {
  it("removes every layer that was drawn, the affected area too", () => {
    const spies = adapterWithSpies();
    const drawn = drawLayers(
      spies.adapter,
      [layer(SAMPLE_ALERT_LAYER, { features: POINTS })],
      shown(SAMPLE_ALERT_LAYER.id, [sampleArea("zone")]),
      NOTHING,
      context(),
    );
    clearDrawn(spies.adapter, drawn);
    expect(spies.remove.mock.calls.map(([id]) => id).sort()).toEqual(
      [DETAIL_LAYER_ID, SAMPLE_ALERT_LAYER.id].sort(),
    );
  });

  it("does nothing when nothing was drawn", () => {
    const spies = adapterWithSpies();
    clearDrawn(spies.adapter, NOTHING);
    expect(spies.remove).not.toHaveBeenCalled();
  });
});
