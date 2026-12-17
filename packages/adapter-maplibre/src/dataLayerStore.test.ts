// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapTileOverlay } from "@mapcairn/core";
import type { Map as MapLibreMap } from "maplibre-gl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DataLayerStore, type TileLayerReport } from "./dataLayerStore";
import { DataLayerTileRequests } from "./dataLayerTileRequests";
import { FakeMapLibreMap } from "./maplibreTestEngine";

const OVERLAY: MapTileOverlay = {
  tiles: "https://t.test/{z}/{x}/{y}.png",
  tileSize: 256,
  maxzoom: 9,
};

const SHAPES = {
  geometries: [
    {
      type: "Polygon" as const,
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
        ],
      ] as const,
    },
  ],
  colour: "#d55e00",
};

/** A store over a fake engine map and a host that records what it is told. */
const VECTOR_TILES = "https://v.test/{z}/{x}/{y}.pbf";

/** A vector tile layer of roads. */
const VECTOR_ROADS: Parameters<DataLayerStore["set"]>[1] = {
  kind: "vector",
  tiles: {
    source: {
      tiles: "https://v.test/{z}/{x}/{y}.pbf",
      minzoom: 0,
      maxzoom: 14,
      encoding: "mlt",
    },
    layers: [
      {
        sourceLayer: "roads",
        geometry: "line",
        rule: {
          kind: "fixed",
          look: {
            colour: "#0072b2",
            fillOpacity: 0,
            pattern: "solid",
            dash: "solid",
            width: 2,
          },
        },
      },
    ],
  },
};

function setup(ready = true) {
  const engine = new FakeMapLibreMap({
    container: document.createElement("div"),
    style: "https://tiles.example/style",
    center: [0, 0],
    zoom: 1,
    bearing: 0,
  });
  engine.fire("style.load");
  const map = engine as unknown as MapLibreMap;
  const state = { ready };
  const carried = vi.fn<(source: string, tiles: string) => TileLayerReport>(
    () => "none",
  );
  const register = vi.fn();
  const release = vi.fn();
  const registerVector = vi.fn();
  const releaseVector = vi.fn();
  const changed = vi.fn();
  const tileRequests = new DataLayerTileRequests();
  const store = new DataLayerStore({
    readyMap: () => (state.ready ? map : undefined),
    changed,
    tileSources: { carriedReport: carried, register, release },
    vectorSources: { register: registerVector, release: releaseVector },
    tileRequests,
  });
  return {
    engine,
    map,
    state,
    store,
    carried,
    register,
    release,
    registerVector,
    releaseVector,
    changed,
    tileRequests,
  };
}

beforeEach(() => {
  FakeMapLibreMap.reset();
});

describe("DataLayerStore", () => {
  it("draws nothing until the host has a ready map, then draws what it keeps on restore", () => {
    const { engine, map, state, store, changed } = setup(false);
    store.set("area", { kind: "shapes", shapes: SHAPES });
    expect(changed).toHaveBeenCalledTimes(1);
    expect(engine.sources.size).toBe(0);
    state.ready = true;
    store.restore(map);
    expect([...engine.sources.keys()]).toEqual(["mapcairn:area"]);
  });

  it("draws the layers after one the engine refuses when restoring", () => {
    const { engine, map, state, store } = setup(false);
    for (const id of ["first", "refused", "last"]) {
      store.set(id, { kind: "shapes", shapes: SHAPES });
    }
    state.ready = true;
    const addSource = engine.addSource.bind(engine);
    vi.spyOn(engine, "addSource").mockImplementation((id, spec) => {
      if (id === "mapcairn:refused") {
        throw new Error("The engine refused this source.");
      }
      addSource(id, spec);
    });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => store.restore(map)).not.toThrow();
    expect([...engine.sources.keys()]).toEqual([
      "mapcairn:first",
      "mapcairn:last",
    ]);
    expect(logged).toHaveBeenCalledTimes(1);
  });

  it("tells the host of a tile layer being set or drawn again with new tiles, but not of the same overlay again or of removing one it never held", () => {
    const { store, changed } = setup();
    store.setTiles("imagery", OVERLAY);
    expect(changed).toHaveBeenCalledTimes(1);
    store.setTiles("imagery", { ...OVERLAY });
    expect(changed).toHaveBeenCalledTimes(1);
    store.setTiles("imagery", {
      ...OVERLAY,
      tiles: "https://t.test/b/{z}/{x}/{y}.png",
    });
    expect(changed).toHaveBeenCalledTimes(2);
    store.remove("missing");
    expect(changed).toHaveBeenCalledTimes(2);
  });

  describe("stacking", () => {
    const shapes = (colour: string) => ({
      kind: "shapes" as const,
      shapes: { ...SHAPES, colour },
    });
    /** The source of each engine layer, bottom first, neighbours that share one collapsed, so a layer split around another shows. */
    const dataSources = (engine: FakeMapLibreMap) =>
      engine.styleLayers
        .map((layer) => String(layer.source))
        .filter((source, index, all) => source !== all[index - 1]);

    it("places each layer as it is drawn, without moving any engine layer, however many are set", () => {
      const { engine, store } = setup();
      const ids = Array.from({ length: 8 }, (_, index) => `layer-${index}`);
      for (const id of ids) {
        store.set(id, shapes("#d55e00"));
      }
      expect(engine.callsOf("moveLayer")).toHaveLength(0);
      expect(dataSources(engine)).toEqual(ids.map((id) => `mapcairn:${id}`));
      expect(engine.styleLayers).toHaveLength(ids.length * 2);
    });

    it("never places a layer before one the engine no longer has, as after a style swap", () => {
      const { engine, map, store } = setup();
      for (const id of ["a", "b"]) {
        store.set(id, shapes("#d55e00"));
      }
      engine.styleLayers = [];
      engine.calls.length = 0;
      store.restore(map);
      expect(engine.callsOf("addLayerBeforeMissing")).toHaveLength(0);
      expect(dataSources(engine)).toEqual(["mapcairn:a", "mapcairn:b"]);
    });

    it("keeps a layer where the stack puts it when it is drawn again with a new look", () => {
      const { engine, store } = setup();
      for (const id of ["a", "b", "c"]) {
        store.set(id, shapes("#d55e00"));
      }
      store.set("b", shapes("#0072b2"));
      expect(dataSources(engine)).toEqual([
        "mapcairn:a",
        "mapcairn:b",
        "mapcairn:c",
      ]);
      expect(engine.callsOf("moveLayer")).toHaveLength(0);
    });

    it("draws a layer under the ones the order names above it, in one pass", () => {
      const { engine, store } = setup();
      store.setOrder(["c", "b", "a"]);
      for (const id of ["a", "b", "c"]) {
        store.set(id, shapes("#d55e00"));
      }
      expect(dataSources(engine)).toEqual([
        "mapcairn:c",
        "mapcairn:b",
        "mapcairn:a",
      ]);
      store.set("b", shapes("#0072b2"));
      expect(dataSources(engine)).toEqual([
        "mapcairn:c",
        "mapcairn:b",
        "mapcairn:a",
      ]);
    });

    describe("setOrder moves only the layers out of place", () => {
      const names = ["a", "b", "c", "d", "e"];
      const filled = () => {
        const made = setup();
        for (const id of names) {
          made.store.set(id, shapes("#d55e00"));
        }
        made.engine.calls.length = 0;
        return made;
      };
      const moves = (engine: FakeMapLibreMap) =>
        engine.callsOf("moveLayer").length;

      it("moves nothing when the order names the stack as it already is", () => {
        const { engine, store } = filled();
        store.setOrder(names);
        expect(moves(engine)).toBe(0);
      });

      it("moves one layer, two engine layers, to take the top layer to the bottom", () => {
        const { engine, store } = filled();
        store.setOrder(["e", "a", "b", "c", "d"]);
        expect(moves(engine)).toBe(2);
        expect(dataSources(engine)).toEqual(
          ["e", "a", "b", "c", "d"].map((id) => `mapcairn:${id}`),
        );
      });

      it("moves one layer to swap two neighbours", () => {
        const { engine, store } = filled();
        store.setOrder(["b", "a", "c", "d", "e"]);
        expect(moves(engine)).toBe(2);
      });

      it("moves all but one layer when the order is reversed", () => {
        const { engine, store } = filled();
        store.setOrder([...names].reverse());
        expect(moves(engine)).toBe(8);
      });

      it("ends in the named order, with each layer's engine layers together, for every order of four layers", () => {
        const permute = (items: string[]): string[][] =>
          items.length < 2
            ? [items]
            : items.flatMap((item, index) =>
                permute([
                  ...items.slice(0, index),
                  ...items.slice(index + 1),
                ]).map((rest) => [item, ...rest]),
              );
        for (const order of permute(["a", "b", "c", "d"])) {
          const { engine, store } = setup();
          for (const id of ["a", "b", "c", "d"]) {
            store.set(id, shapes("#d55e00"));
          }
          store.setOrder(order);
          expect(dataSources(engine)).toEqual(
            order.map((id) => `mapcairn:${id}`),
          );
          expect(engine.styleLayers).toHaveLength(8);
        }
      });

      it("leaves a layer the order does not name above the named ones", () => {
        const { engine, store } = filled();
        store.setOrder(["c", "b"]);
        expect(dataSources(engine)).toEqual(
          ["c", "b", "a", "d", "e"].map((id) => `mapcairn:${id}`),
        );
      });
    });

    it("moves layers only when the order itself changes", () => {
      const { engine, store } = setup();
      for (const id of ["a", "b"]) {
        store.set(id, shapes("#d55e00"));
      }
      store.setOrder(["b", "a"]);
      expect(engine.callsOf("moveLayer").length).toBeGreaterThan(0);
      expect(dataSources(engine)).toEqual(["mapcairn:b", "mapcairn:a"]);
    });

    it("restores the layers of a new style in stack order without moving any", () => {
      const { engine, map, store } = setup();
      store.setOrder(["b", "a", "c"]);
      for (const id of ["a", "b", "c"]) {
        store.set(id, shapes("#d55e00"));
      }
      engine.styleLayers = [];
      engine.calls.length = 0;
      store.restore(map);
      expect(engine.callsOf("moveLayer")).toHaveLength(0);
      expect(dataSources(engine)).toEqual([
        "mapcairn:b",
        "mapcairn:a",
        "mapcairn:c",
      ]);
    });
  });

  describe("setting a layer that is already drawn", () => {
    const feature = (id: string, shape: "circle" | "square" = "circle") => ({
      id,
      position: { lat: 1, lng: 2 },
      colour: "#d55e00",
      radius: 6,
      shape,
    });

    it("updates the data of a GeoJSON layer in place when only the data changed", () => {
      const { engine, store } = setup();
      store.set("pins", { kind: "features", features: [feature("a")] });
      engine.calls.length = 0;
      store.set("pins", {
        kind: "features",
        features: [feature("a"), feature("b")],
      });
      expect(engine.callsOf("setData")).toHaveLength(1);
      expect(engine.callsOf("addSource")).toHaveLength(0);
      expect(engine.callsOf("removeSource")).toHaveLength(0);
      expect(engine.callsOf("removeLayer")).toHaveLength(0);
      const data = engine.sources.get("mapcairn:pins")?.data as {
        features: unknown[];
      };
      expect(data.features).toHaveLength(2);
    });

    it("adds the marker image a changed feature needs before updating in place", () => {
      const { engine, store } = setup();
      store.set("pins", { kind: "features", features: [feature("a")] });
      const before = engine.listImages().length;
      store.set("pins", {
        kind: "features",
        features: [feature("a", "square")],
      });
      expect(engine.listImages().length).toBe(before + 1);
      expect(engine.callsOf("setData")).toHaveLength(1);
    });

    it("does not move any layer or touch the opacity when the data is updated in place", () => {
      const { engine, store } = setup();
      store.set("pins", { kind: "features", features: [feature("a")] });
      store.setOpacity("pins", 0.4);
      engine.calls.length = 0;
      store.set("pins", { kind: "features", features: [feature("b")] });
      expect(engine.callsOf("moveLayer")).toHaveLength(0);
      expect(engine.callsOf("setPaintProperty")).toHaveLength(0);
      expect(engine.getLayer("mapcairn:pins:points")?.paint).toMatchObject({
        "icon-opacity": 0.4,
      });
    });

    it("draws the layer afresh when its style layers change, such as a new colour", () => {
      const { engine, store } = setup();
      store.set("area", { kind: "shapes", shapes: SHAPES });
      engine.calls.length = 0;
      store.set("area", {
        kind: "shapes",
        shapes: { ...SHAPES, colour: "#0072b2" },
      });
      expect(engine.callsOf("setData")).toHaveLength(0);
      expect(engine.callsOf("removeSource")).toHaveLength(1);
      expect(engine.callsOf("addSource")).toHaveLength(1);
      expect(engine.getLayer("mapcairn:area:fill")?.paint).toMatchObject({
        "fill-color": "#0072b2",
      });
    });

    it("tells the host once for each set, whether the layer is updated in place or not", () => {
      const { store, changed } = setup();
      store.set("pins", { kind: "features", features: [feature("a")] });
      store.set("pins", { kind: "features", features: [feature("b")] });
      expect(changed).toHaveBeenCalledTimes(2);
    });

    it("still finds the features of an updated layer under a tap", () => {
      const { engine, store } = setup();
      store.set("pins", { kind: "features", features: [feature("a")] });
      store.set("pins", { kind: "features", features: [feature("b")] });
      engine.features = [
        {
          layer: { id: "mapcairn:pins:points" },
          properties: { "mapcairn:layer": "pins", "mapcairn:id": "b" },
        },
      ];
      expect(store.hitsAt(5, 5)).toEqual([{ layerId: "pins", featureId: "b" }]);
    });

    it("updates styled shapes and a heatmap of points in place too", () => {
      const { engine, store } = setup();
      const look = {
        colour: "#0072b2",
        fillOpacity: 0.2,
        pattern: "solid" as const,
        dash: "solid" as const,
        width: 2,
      };
      const area = (id: string) => ({
        kind: "styled" as const,
        layer: {
          geometry: "area" as const,
          shapes: [
            {
              id,
              geometry: SHAPES
                .geometries[0] as (typeof SHAPES.geometries)[number],
              look,
            },
          ],
        },
      });
      const heat = (weight: number) => ({
        kind: "heatmap" as const,
        heatmap: {
          source: {
            kind: "points" as const,
            points: [{ position: { lat: 1, lng: 2 }, weight }],
          },
          style: { ramp: ["#fee8c8", "#e34a33"], radius: 20, intensity: 1 },
        },
      });
      store.set("regions", area("a"));
      store.set("density", heat(1));
      engine.calls.length = 0;
      store.set("regions", area("b"));
      store.set("density", heat(3));
      expect(engine.callsOf("setData")).toHaveLength(2);
      expect(engine.callsOf("addSource")).toHaveLength(0);
      expect(engine.callsOf("removeLayer")).toHaveLength(0);
    });

    it("draws a layer afresh when its kind changes the source type", () => {
      const { engine, store } = setup();
      store.set("layer", { kind: "shapes", shapes: SHAPES });
      engine.calls.length = 0;
      store.setTiles("layer", OVERLAY);
      expect(engine.callsOf("setData")).toHaveLength(0);
      expect(engine.callsOf("addSource")).toHaveLength(1);
    });

    it("logs, and does not throw, when the engine refuses the new data", async () => {
      const { engine, store } = setup();
      store.set("pins", { kind: "features", features: [feature("a")] });
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      vi.spyOn(engine, "getSource").mockReturnValue({
        setData: () => Promise.reject(new Error("bad data")),
      });
      store.set("pins", { kind: "features", features: [feature("b")] });
      await Promise.resolve();
      await Promise.resolve();
      expect(logged).toHaveBeenCalledWith(
        'Data layer "pins" could not be updated',
        expect.any(Error),
      );
      logged.mockRestore();
    });

    it("draws afresh when the engine lost the layer, as a style swap does", () => {
      const { engine, store } = setup();
      store.set("pins", { kind: "features", features: [feature("a")] });
      engine.styleLayers = [];
      engine.sources.clear();
      engine.calls.length = 0;
      store.set("pins", { kind: "features", features: [feature("b")] });
      expect(engine.callsOf("setData")).toHaveLength(0);
      expect(engine.getLayer("mapcairn:pins:points")).toBeDefined();
    });
  });

  describe("setOpacity", () => {
    it("changes the paint of a drawn layer without drawing it again or telling the host", () => {
      const { engine, store, changed, register } = setup();
      store.setTiles("imagery", OVERLAY);
      store.setOpacity("imagery", 0.4);
      expect(engine.getLayer("mapcairn:imagery:tiles")?.paint).toMatchObject({
        "raster-opacity": 0.4,
      });
      expect(changed).toHaveBeenCalledTimes(1);
      expect(register).toHaveBeenCalledTimes(1);
    });

    it("draws a layer set afterwards, drawn again or restored with it", () => {
      const { engine, map, store } = setup();
      store.setOpacity("imagery", 0.4);
      store.setTiles("imagery", OVERLAY);
      expect(engine.getLayer("mapcairn:imagery:tiles")?.paint).toMatchObject({
        "raster-opacity": 0.4,
      });
      store.setTiles("imagery", {
        ...OVERLAY,
        tiles: "https://t.test/b/{z}/{x}/{y}.png",
      });
      engine.styleLayers = [];
      store.restore(map);
      expect(engine.getLayer("mapcairn:imagery:tiles")?.paint).toMatchObject({
        "raster-opacity": 0.4,
      });
    });

    it("keeps the opacity until the layer is removed", () => {
      const { engine, store } = setup();
      store.setOpacity("imagery", 0.4);
      store.remove("imagery");
      store.setTiles("imagery", OVERLAY);
      expect(engine.getLayer("mapcairn:imagery:tiles")?.paint).toEqual({});
    });

    it("waits for the style, and for a layer that is not drawn", () => {
      const { engine, store } = setup(false);
      expect(() => store.setOpacity("never", 0.4)).not.toThrow();
      store.setTiles("imagery", OVERLAY);
      store.setOpacity("imagery", 0.4);
      expect(engine.getLayer("mapcairn:imagery:tiles")).toBeUndefined();
    });
  });

  it("registers a drawn tile source with the report it carried, and releases it on erase", () => {
    const { store, carried, register, release, changed } = setup();
    carried.mockReturnValue("slow");
    store.setTiles("imagery", OVERLAY);
    expect(carried).toHaveBeenCalledWith("mapcairn:imagery", OVERLAY.tiles);
    expect(register).toHaveBeenCalledWith(
      "mapcairn:imagery",
      "imagery",
      OVERLAY.tiles,
      "slow",
    );
    store.remove("imagery");
    expect(release).toHaveBeenCalledWith("mapcairn:imagery");
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("asks for the carried report before it releases the source it draws over", () => {
    const { store, carried, release } = setup();
    store.setTiles("imagery", OVERLAY);
    release.mockClear();
    store.setTiles("imagery", { ...OVERLAY, maxzoom: 10 });
    expect(carried.mock.invocationCallOrder.at(-1)).toBeLessThan(
      release.mock.invocationCallOrder[0] as number,
    );
  });

  it("keeps the template of a drawn tile layer and drops it when the layer is removed", () => {
    const { store, tileRequests } = setup();
    const tile = "https://t.test/3/2/5.png";
    store.setTiles("imagery", OVERLAY);
    expect(tileRequests.transform(tile).referrerPolicy).toBe("no-referrer");
    store.remove("imagery");
    expect(tileRequests.transform(tile).referrerPolicy).toBeUndefined();
  });

  it("releases a layer removed during a style swap when the swap finishes", () => {
    const { engine, map, state, store, release, tileRequests } = setup();
    const tile = "https://t.test/3/2/5.png";
    store.setTiles("imagery", OVERLAY);
    state.ready = false;
    store.remove("imagery");
    release.mockClear();
    state.ready = true;
    store.restore(map);
    expect(release).toHaveBeenCalledWith("mapcairn:imagery");
    expect(engine.sources.size).toBe(0);
    expect(engine.getLayer("mapcairn:imagery:tiles")).toBeUndefined();
    expect(tileRequests.transform(tile).referrerPolicy).toBeUndefined();
  });

  it("watches a drawn vector layer's source, and stops when the layer is removed", () => {
    const { store, registerVector, releaseVector } = setup();
    store.set("roads", VECTOR_ROADS);
    expect(registerVector).toHaveBeenCalledExactlyOnceWith(
      "mapcairn:roads",
      "roads",
      VECTOR_TILES,
    );
    store.remove("roads");
    expect(releaseVector).toHaveBeenCalledWith("mapcairn:roads");
  });

  it("counts a drawn vector layer's tiles like a raster layer's, with the report it carried", () => {
    const { store, carried, register, release } = setup();
    carried.mockReturnValue("slow");
    store.set("roads", VECTOR_ROADS);
    expect(carried).toHaveBeenCalledWith("mapcairn:roads", VECTOR_TILES);
    expect(register).toHaveBeenCalledExactlyOnceWith(
      "mapcairn:roads",
      "roads",
      VECTOR_TILES,
      "slow",
    );
    store.remove("roads");
    expect(release).toHaveBeenCalledWith("mapcairn:roads");
  });

  it("watches no source of a raster layer or one that holds its own data", () => {
    const { store, registerVector } = setup();
    store.setTiles("imagery", OVERLAY);
    store.set("area", { kind: "shapes", shapes: SHAPES });
    expect(registerVector).not.toHaveBeenCalled();
  });

  it("keeps no template for a layer that holds its own data", () => {
    const { store, tileRequests } = setup();
    store.set("area", { kind: "shapes", shapes: SHAPES });
    expect(
      tileRequests.transform("https://t.test/3/2/5.png").referrerPolicy,
    ).toBeUndefined();
  });

  it("registers no source for a layer that is not tiles", () => {
    const { store, carried, register } = setup();
    store.set("area", { kind: "shapes", shapes: SHAPES });
    expect(carried).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
  });

  it("tells the host that a picture taken earlier may be out of date when the order changes, and not when the same list comes again", () => {
    const { store, changed } = setup();
    store.setTiles("imagery", OVERLAY);
    store.set("area", { kind: "shapes", shapes: SHAPES });
    changed.mockClear();
    store.setOrder(["area", "imagery"]);
    expect(changed).toHaveBeenCalledTimes(1);
    store.setOrder(["area", "imagery"]);
    expect(changed).toHaveBeenCalledTimes(1);
    store.setOrder(["imagery", "area"]);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("keeps the order for a layer that is set later, and for one that was removed and comes back", () => {
    const { engine, store } = setup();
    store.setOrder(["area", "imagery"]);
    store.setTiles("imagery", OVERLAY);
    store.set("area", { kind: "shapes", shapes: SHAPES });
    const sources = () => engine.styleLayers.map((layer) => layer.source);
    expect(new Set(sources()).size).toBe(2);
    expect(sources().at(-1)).toBe("mapcairn:imagery");
    store.remove("area");
    store.set("area", { kind: "shapes", shapes: SHAPES });
    expect(sources().at(-1)).toBe("mapcairn:imagery");
  });

  it("finds no hits, and no tap, without a ready map", () => {
    const { store, state } = setup();
    store.set("area", { kind: "shapes", shapes: SHAPES });
    state.ready = false;
    expect(store.hitsAt(1, 1)).toEqual([]);
    expect(store.tapAt(1, 1)).toBeNull();
  });
});
