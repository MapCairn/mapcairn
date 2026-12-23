// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { BasemapDefinition, MapFeature, MapHeatmap } from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  canvasStub,
  describeDataLayers,
  FakeMapLibreMap,
  simulateFeatureHits,
  TEST_ADAPTER_OPTIONS,
} from "./maplibreTestEngine";

// Characterizes what the adapter does with its data layers over time: which
// engine calls it makes and in what order, what it keeps across a style swap,
// and what it forgets. The same expectations held before the store moved out
// of the adapter, so they pin that nothing changed.
vi.mock("maplibre-gl", async () => ({
  Map: (await import("./maplibreTestEngine")).FakeMapLibreMap,
  GPUInitializationError: (await import("./maplibreTestEngine"))
    .FakeGPUInitializationError,
  setWorkerUrl: vi.fn(),
}));
vi.mock("maplibre-gl/dist/maplibre-gl.css", () => ({}));
vi.mock("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url", () => ({
  default: "mock-maplibre-worker-url",
}));

import { MapLibreMapAdapter } from "./MapLibreMapAdapter";

const STREETS: BasemapDefinition = {
  id: "streets",
  name: "Streets",
  source: {
    kind: "raster",
    tileUrl: "https://tiles.example/{z}/{x}/{y}.png",
    tileSize: 256,
  },
  minZoom: 0,
  maxZoom: 19,
  thumbnail: "/basemaps/streets.jpg",
  attribution: [{ text: "© OpenStreetMap contributors" }],
  appearance: "light",
};

const OTHER: BasemapDefinition = { ...STREETS, id: "other", name: "Other" };

const POINT: MapFeature = {
  id: "a",
  position: { lat: 48.86, lng: 2.35 },
  color: "#e69f00",
  radius: 6,
  shape: "circle",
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
  color: "#d55e00",
};

const OVERLAY = {
  tiles: "https://t.test/{z}/{x}/{y}.png",
  tileSize: 256 as const,
  maxZoom: 9,
};

const HEAT_STYLE: MapHeatmap["style"] = {
  ramp: ["#fee8c8", "#e34a33"],
  radius: 20,
  intensity: 1,
};

const ENGINE_METHODS = [
  "addImage",
  "addSource",
  "addLayer",
  "moveLayer",
  "removeLayer",
  "removeSource",
  "setPaintProperty",
] as const;

/** The ids of the data layers the engine holds, lowest first. */
function dataLayerIds(map: FakeMapLibreMap): string[] {
  return describeDataLayers(map).map(({ id }) => id);
}

let restoreCanvas = () => {};

beforeEach(() => {
  FakeMapLibreMap.reset();
  restoreCanvas = canvasStub.install();
});

afterEach(() => {
  vi.useRealTimers();
  restoreCanvas();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

/** A mounted map, with every engine call that changes the style written to one list. */
async function mountedWithLog(
  adapter = new MapLibreMapAdapter(TEST_ADAPTER_OPTIONS),
) {
  const host = document.createElement("div");
  document.body.append(host);
  const mounting = adapter.mount(host, {
    view: { center: { lat: 0, lng: 0 }, zoom: 3, bearing: 0 },
    basemap: STREETS,
    reducedMotion: false,
  });
  await vi.waitFor(() => {
    expect(FakeMapLibreMap.instances.length).toBe(1);
  });
  const map = FakeMapLibreMap.instances[0] as FakeMapLibreMap;
  const log: string[] = [];
  const addLayer = map.addLayer.bind(map);
  for (const method of ENGINE_METHODS) {
    const original = map[method].bind(map) as (...args: unknown[]) => unknown;
    vi.spyOn(map, method).mockImplementation(((...args: unknown[]) => {
      log.push(
        method === "setPaintProperty" || method === "addImage"
          ? `${method} ${String(args[0])}`
          : `${method} ${describe_(args[0])}`,
      );
      return original(...args);
    }) as never);
  }
  map.fire("load");
  await mounting;
  return { adapter, map, log, addLayer };
}

function describe_(argument: unknown): string {
  return typeof argument === "string"
    ? argument
    : String((argument as { id: string }).id);
}

describe("MapLibreMapAdapter data layer store", () => {
  describe("request referrer", () => {
    type Transform = (
      url: string,
      type: string,
    ) => { url: string; referrerPolicy?: string };

    const transformOf = (map: FakeMapLibreMap) =>
      map.options.transformRequest as Transform;

    it("sends no referrer with the tiles of a raster data layer, and the basemap keeps its own policy", async () => {
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      adapter.setTileLayer("imagery", OVERLAY);
      const transform = transformOf(map);
      expect(transform("https://t.test/3/2/5.png", "Tile")).toEqual({
        url: "https://t.test/3/2/5.png",
        referrerPolicy: "no-referrer",
      });
      expect(transform("https://tiles.example/3/2/5.png", "Tile")).toEqual({
        url: "https://tiles.example/3/2/5.png",
      });
    });

    it("sends no referrer with the tiles of a vector data layer", async () => {
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      adapter.setVectorLayer("regions", {
        source: {
          tiles: "https://v.test/{z}/{x}/{y}.pbf",
          minZoom: 0,
          maxZoom: 9,
        },
        layers: [
          {
            sourceLayer: "area",
            geometry: "area",
            rule: {
              kind: "fixed",
              look: {
                color: "#d55e00",
                fillOpacity: 0.5,
                pattern: "solid",
                dash: "solid",
                width: 1,
              },
            },
          },
        ],
      });
      expect(transformOf(map)("https://v.test/3/2/5.pbf", "Tile")).toEqual({
        url: "https://v.test/3/2/5.pbf",
        referrerPolicy: "no-referrer",
      });
    });

    it("stops applying it when the layer is removed", async () => {
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      adapter.setTileLayer("imagery", OVERLAY);
      adapter.removeLayer("imagery");
      expect(transformOf(map)("https://t.test/3/2/5.png", "Tile")).toEqual({
        url: "https://t.test/3/2/5.png",
      });
    });
  });

  describe("refreshLayer", () => {
    type Transform = (
      url: string,
      type: string,
    ) => { url: string; referrerPolicy?: string; cache?: string };
    const transformOf = (map: FakeMapLibreMap) =>
      map.options.transformRequest as Transform;
    const TILE = "https://t.test/3/2/5.png";

    it("draws the tile layer again, so its tiles are requested afresh, and no other layer", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      adapter.setTileLayer("imagery", OVERLAY);
      adapter.setFeatureLayer("quakes", [POINT]);
      adapter.setShapeLayer("area", SHAPES);
      log.length = 0;
      adapter.refreshLayer("imagery");
      expect(log.filter((call) => call.startsWith("removeSource"))).toEqual([
        "removeSource mapcairn:imagery",
      ]);
      expect(log.filter((call) => call.startsWith("addSource"))).toEqual([
        "addSource mapcairn:imagery",
      ]);
    });

    it("asks the browser to revalidate that layer's tiles, and no others", async () => {
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      adapter.setTileLayer("imagery", OVERLAY);
      adapter.setTileLayer("other", {
        ...OVERLAY,
        tiles: "https://o.test/{z}/{x}/{y}.png",
      });
      expect(transformOf(map)(TILE, "Tile").cache).toBeUndefined();
      adapter.refreshLayer("imagery");
      expect(transformOf(map)(TILE, "Tile")).toEqual({
        url: TILE,
        referrerPolicy: "no-referrer",
        cache: "no-cache",
      });
      expect(transformOf(map)("https://o.test/3/2/5.png", "Tile")).toEqual({
        url: "https://o.test/3/2/5.png",
        referrerPolicy: "no-referrer",
      });
      expect(
        transformOf(map)("https://tiles.example/3/2/5.png", "Tile"),
      ).toEqual({ url: "https://tiles.example/3/2/5.png" });
    });

    it("keeps revalidating through a basemap swap, until the layer is removed", async () => {
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      adapter.setTileLayer("imagery", OVERLAY);
      adapter.refreshLayer("imagery");
      const swapping = adapter.setBasemap(OTHER);
      map.fire("style.load");
      await swapping;
      expect(transformOf(map)(TILE, "Tile").cache).toBe("no-cache");
      adapter.removeLayer("imagery");
      adapter.setTileLayer("imagery", OVERLAY);
      expect(transformOf(map)(TILE, "Tile").cache).toBeUndefined();
    });

    it("refreshes a vector tile layer the same way", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      adapter.setVectorLayer("regions", {
        source: {
          tiles: "https://v.test/{z}/{x}/{y}.pbf",
          minZoom: 0,
          maxZoom: 9,
        },
        layers: [
          {
            sourceLayer: "area",
            geometry: "area",
            rule: {
              kind: "fixed",
              look: {
                color: "#d55e00",
                fillOpacity: 0.5,
                pattern: "solid",
                dash: "solid",
                width: 1,
              },
            },
          },
        ],
      });
      log.length = 0;
      adapter.refreshLayer("regions");
      expect(log).toContain("addSource mapcairn:regions");
      expect(transformOf(map)("https://v.test/3/2/5.pbf", "Tile").cache).toBe(
        "no-cache",
      );
    });

    it("refreshes a heatmap of vector tiles, and ignores a heatmap of given points", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      adapter.setHeatmapLayer("density", {
        source: {
          kind: "vector",
          source: {
            tiles: "https://h.test/{z}/{x}/{y}.pbf",
            minZoom: 0,
            maxZoom: 9,
          },
          sourceLayer: "points",
        },
        style: HEAT_STYLE,
      });
      adapter.setHeatmapLayer("dots", {
        source: { kind: "points", points: [] },
        style: HEAT_STYLE,
      });
      log.length = 0;
      adapter.refreshLayer("dots");
      expect(log).toEqual([]);
      adapter.refreshLayer("density");
      expect(log).toContain("addSource mapcairn:density");
      expect(transformOf(map)("https://h.test/3/2/5.pbf", "Tile").cache).toBe(
        "no-cache",
      );
    });

    it("changes nothing for an id that is not drawn or a layer that has no tiles", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      adapter.setFeatureLayer("quakes", [POINT]);
      log.length = 0;
      adapter.refreshLayer("quakes");
      adapter.refreshLayer("never-drawn");
      expect(log).toEqual([]);
    });

    it("remembers a refresh made before the style loaded, and draws the layer with it", async () => {
      const { adapter, map } = await mountedWithLog();
      adapter.setTileLayer("imagery", OVERLAY);
      adapter.refreshLayer("imagery");
      map.fire("style.load");
      expect(transformOf(map)(TILE, "Tile").cache).toBe("no-cache");
    });
  });

  describe("drawing and erasing", () => {
    it("draws a layer as its source, then its layers bottom first, with no move", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      adapter.setShapeLayer("area", SHAPES);
      const layers = map.styleLayers.map((layer) => String(layer.id));
      expect(log).toEqual([
        "addSource mapcairn:area",
        ...layers.map((id) => `addLayer ${id}`),
      ]);
    });

    it("updates a layer set again with the same shapes in place, with no removal and no move", async () => {
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      adapter.setShapeLayer("area", SHAPES);
      map.calls.length = 0;
      adapter.setShapeLayer("area", SHAPES);
      expect(map.callsOf("setData")).toHaveLength(1);
      for (const method of ["removeLayer", "removeSource", "addSource"]) {
        expect(map.callsOf(method)).toHaveLength(0);
      }
    });

    it("erases a layer's own layers, then its source, before it draws it again with a new look", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      adapter.setShapeLayer("area", SHAPES);
      const layers = map.styleLayers.map((layer) => String(layer.id));
      log.length = 0;
      adapter.setShapeLayer("area", { ...SHAPES, color: "#0072b2" });
      expect(log).toEqual([
        ...layers.map((id) => `removeLayer ${id}`),
        "removeSource mapcairn:area",
        "addSource mapcairn:area",
        ...layers.map((id) => `addLayer ${id}`),
      ]);
    });

    it("adds the marker image of a point once, before its source", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      adapter.setFeatureLayer("pts", [POINT, { ...POINT, id: "b" }]);
      const images = log.filter((entry) => entry.startsWith("addImage"));
      expect(images).toHaveLength(1);
      expect(log.indexOf(images[0] as string)).toBeLessThan(
        log.indexOf("addSource mapcairn:pts"),
      );
    });

    it("stacks layers in the order they were first set, whatever their kind, until an order is set", async () => {
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      adapter.setFeatureLayer("pts", [POINT]);
      adapter.setShapeLayer("area", SHAPES);
      adapter.setTileLayer("imagery", OVERLAY);
      adapter.setShapeLayer("area", SHAPES);
      expect(dataLayerIds(map)).toEqual(["pts", "area", "imagery"]);
    });

    describe("setLayerOrder", () => {
      it("moves only the layers out of place when the order changes", async () => {
        const { adapter, map } = await mountedWithLog();
        map.fire("style.load");
        for (const id of ["a", "b", "c", "d"]) {
          adapter.setShapeLayer(id, SHAPES);
        }
        map.calls.length = 0;
        adapter.setLayerOrder(["d", "a", "b", "c"]);
        expect(map.callsOf("moveLayer")).toHaveLength(2);
        expect(dataLayerIds(map)).toEqual(["d", "a", "b", "c"]);
      });

      it("stacks the named layers bottom first, each one's engine layers together, over the basemap", async () => {
        const { adapter, map } = await mountedWithLog();
        map.fire("style.load");
        const basemap = map.styleLayers.map((layer) => String(layer.id));
        adapter.setFeatureLayer("pts", [POINT]);
        adapter.setShapeLayer("area", SHAPES);
        adapter.setTileLayer("imagery", OVERLAY);
        adapter.setLayerOrder(["pts", "imagery", "area"]);
        const ids = map.styleLayers.map((layer) => String(layer.id));
        expect(ids.slice(0, basemap.length)).toEqual(basemap);
        const sources = ids
          .slice(basemap.length)
          .map((id) => id.split(":")[1] as string);
        expect(sources.filter((id, at) => id !== sources[at - 1])).toEqual([
          "pts",
          "imagery",
          "area",
        ]);
        expect(sources.length).toBeGreaterThan(3);
      });

      it("makes no engine call for the same list again", async () => {
        const { adapter, map, log } = await mountedWithLog();
        map.fire("style.load");
        adapter.setFeatureLayer("pts", [POINT]);
        adapter.setTileLayer("imagery", OVERLAY);
        adapter.setLayerOrder(["pts", "imagery"]);
        log.length = 0;
        adapter.setLayerOrder(["pts", "imagery"]);
        expect(log).toEqual([]);
      });

      it("keeps a layer's place when it is drawn again, and through a new style", async () => {
        const { adapter, map } = await mountedWithLog();
        map.fire("style.load");
        adapter.setFeatureLayer("pts", [POINT]);
        adapter.setTileLayer("imagery", OVERLAY);
        adapter.setLayerOrder(["pts", "imagery"]);
        adapter.setFeatureLayer("pts", [POINT, { ...POINT, id: "b" }]);
        adapter.setTileLayer("imagery", { ...OVERLAY, maxZoom: 10 });
        expect(dataLayerIds(map)).toEqual(["pts", "imagery"]);
        void adapter.setBasemap(OTHER).catch(() => undefined);
        map.styleLayers = [];
        map.sources.clear();
        map.fire("style.load");
        expect(dataLayerIds(map)).toEqual(["pts", "imagery"]);
      });

      it("keeps a list given before the style loads, and applies it once it has", async () => {
        const { adapter, map } = await mountedWithLog();
        adapter.setFeatureLayer("pts", [POINT]);
        adapter.setTileLayer("imagery", OVERLAY);
        adapter.setLayerOrder(["pts", "imagery"]);
        map.fire("style.load");
        expect(dataLayerIds(map)).toEqual(["pts", "imagery"]);
      });
    });

    it("keeps the order layers were set in within one kind", async () => {
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      adapter.setShapeLayer("first", SHAPES);
      adapter.setShapeLayer("second", SHAPES);
      adapter.setShapeLayer("first", SHAPES);
      const order = map.styleLayers.map((layer) => String(layer.id));
      expect(
        order.findIndex((id) => id.startsWith("mapcairn:first")),
      ).toBeLessThan(order.findIndex((id) => id.startsWith("mapcairn:second")));
    });

    it("does not draw a tile layer again when the same overlay is set again", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      adapter.setTileLayer("imagery", OVERLAY);
      log.length = 0;
      adapter.setTileLayer("imagery", { ...OVERLAY });
      expect(log).toEqual([]);
    });

    it("draws a tile layer again when its tile size, zoom or tiles change", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      adapter.setTileLayer("imagery", OVERLAY);
      for (const next of [
        { ...OVERLAY, tileSize: 512 as const },
        { ...OVERLAY, maxZoom: 10 },
        { ...OVERLAY, tiles: "https://t.test/2/{z}/{x}/{y}.png" },
      ]) {
        log.length = 0;
        adapter.setTileLayer("imagery", next);
        expect(log).toContain("removeSource mapcairn:imagery");
        expect(log).toContain("addSource mapcairn:imagery");
      }
    });

    it("draws a tile layer afresh when the previous one under its id was another kind", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      adapter.setHeatmapLayer("x", {
        source: { kind: "points", points: [{ position: POINT.position }] },
        style: HEAT_STYLE,
      });
      log.length = 0;
      adapter.setTileLayer("x", OVERLAY);
      expect(log[0]).toMatch(/^removeLayer mapcairn:x:/);
      expect(log).toContain("addSource mapcairn:x");
    });

    it("removes a layer's engine layers and source, and ignores an id it does not hold", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      adapter.setShapeLayer("area", SHAPES);
      const layers = map.styleLayers.map((layer) => String(layer.id));
      log.length = 0;
      adapter.removeLayer("nothing");
      expect(log).toEqual([]);
      adapter.removeLayer("area");
      expect(log).toEqual([
        ...layers.map((id) => `removeLayer ${id}`),
        "removeSource mapcairn:area",
      ]);
      log.length = 0;
      adapter.removeLayer("area");
      expect(log).toEqual([]);
    });

    it("erases only the layers the engine still has", async () => {
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      adapter.setShapeLayer("area", SHAPES);
      map.styleLayers = [];
      map.sources.clear();
      adapter.removeLayer("area");
      expect(map.callsOf("removeLayer")).toEqual([]);
      expect(map.callsOf("removeSource")).toEqual([]);
    });
  });

  describe("before the style is ready", () => {
    it("keeps a layer set before the style loads and draws it from style.load, in the order it was set, with no move", async () => {
      const { adapter, map, log } = await mountedWithLog();
      adapter.setShapeLayer("area", SHAPES);
      adapter.setFeatureLayer("pts", [POINT]);
      expect(log).toEqual([]);
      map.fire("style.load");
      expect(log.some((entry) => entry.startsWith("moveLayer"))).toBe(false);
      expect(log.indexOf("addSource mapcairn:area")).toBeLessThan(
        log.indexOf("addSource mapcairn:pts"),
      );
    });

    it("forgets a layer removed before the style loads", async () => {
      const { adapter, map, log } = await mountedWithLog();
      adapter.setShapeLayer("area", SHAPES);
      adapter.removeLayer("area");
      map.fire("style.load");
      expect(log).toEqual([]);
    });

    it("does not touch the engine while a basemap swap has no style yet", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      void adapter.setBasemap(OTHER).catch(() => undefined);
      log.length = 0;
      adapter.setShapeLayer("area", SHAPES);
      adapter.removeLayer("area");
      adapter.setTileLayer("imagery", OVERLAY);
      expect(log).toEqual([]);
      map.fire("style.load");
      expect(log).toContain("addSource mapcairn:imagery");
      expect(log).not.toContain("addSource mapcairn:area");
    });

    it("draws a kept layer again on each new style, in the order it was set", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      adapter.setShapeLayer("a", SHAPES);
      adapter.setShapeLayer("b", SHAPES);
      void adapter.setBasemap(OTHER).catch(() => undefined);
      map.styleLayers = [];
      map.sources.clear();
      log.length = 0;
      map.fire("style.load");
      const sources = log.filter((entry) => entry.startsWith("addSource"));
      expect(sources).toEqual(["addSource mapcairn:a", "addSource mapcairn:b"]);
      expect(log.some((entry) => entry.startsWith("removeLayer"))).toBe(false);
    });
  });

  describe("failures", () => {
    it("logs a layer that cannot be drawn again after a style swap, and keeps the basemap", async () => {
      const { adapter, map } = await mountedWithLog();
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      map.fire("style.load");
      adapter.setShapeLayer("area", SHAPES);
      void adapter.setBasemap(OTHER).catch(() => undefined);
      vi.spyOn(map, "addSource").mockImplementation(() => {
        throw new Error("no source");
      });
      expect(() => map.fire("style.load")).not.toThrow();
      expect(error).toHaveBeenCalledWith(
        'Data layer "area" could not be drawn again',
        expect.any(Error),
      );
    });

    it("erases what a draw that failed part way left, the next time the layer is drawn", async () => {
      const { adapter, map, addLayer: original } = await mountedWithLog();
      map.fire("style.load");
      let calls = 0;
      vi.spyOn(map, "addLayer").mockImplementation(((
        ...args: Parameters<typeof original>
      ) => {
        calls += 1;
        if (calls === 2) {
          throw new Error("no layer");
        }
        return original(...args);
      }) as never);
      expect(() => adapter.setShapeLayer("area", SHAPES)).toThrow("no layer");
      expect(map.sources.has("mapcairn:area")).toBe(true);
      adapter.setShapeLayer("area", SHAPES);
      expect(
        map.styleLayers.filter((layer) =>
          String(layer.id).startsWith("mapcairn:area:"),
        ),
      ).toHaveLength(
        map.styleLayers.filter((layer) => layer.source === "mapcairn:area")
          .length,
      );
      expect(
        [...map.sources.keys()].filter((id) => id === "mapcairn:area"),
      ).toHaveLength(1);
    });
  });

  describe("tile traffic", () => {
    const requested = (map: FakeMapLibreMap) =>
      map.fire("sourcedataloading", { sourceId: "mapcairn:imagery", tile: {} });

    it("stops watching a tile layer that is replaced by another kind", async () => {
      vi.useFakeTimers();
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      const unavailable = vi.fn();
      adapter.on("tileLayerUnavailable", unavailable);
      adapter.setTileLayer("imagery", OVERLAY);
      requested(map);
      adapter.setShapeLayer("imagery", SHAPES);
      map.fire("idle");
      expect(unavailable).not.toHaveBeenCalled();
    });

    it("tells a tile layer's source from any other on a tile error", async () => {
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      vi.spyOn(console, "error").mockImplementation(() => {});
      const tileError = vi.fn();
      adapter.on("tileError", tileError);
      adapter.setTileLayer("imagery", OVERLAY);
      adapter.setShapeLayer("area", SHAPES);
      map.fire("error", {
        error: new Error("tile"),
        tile: {},
        sourceId: "mapcairn:imagery",
      });
      expect(tileError).not.toHaveBeenCalled();
      map.fire("error", {
        error: new Error("tile"),
        tile: {},
        sourceId: "mapcairn:area",
      });
      expect(tileError).toHaveBeenCalledTimes(1);
    });

    it("keeps a slow report across a draw of the same tiles that has loaded none, so its first tile recovers it", async () => {
      vi.useFakeTimers();
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      const slow = vi.fn();
      const recovered = vi.fn();
      adapter.on("tileLayerSlow", slow);
      adapter.on("tileLayerRecovered", recovered);
      adapter.setTileLayer("imagery", OVERLAY);
      requested(map);
      vi.advanceTimersByTime(10_000);
      expect(slow).toHaveBeenCalledTimes(1);
      adapter.setTileLayer("imagery", { ...OVERLAY, maxZoom: 10 });
      map.fire("sourcedata", {
        sourceId: "mapcairn:imagery",
        tile: {},
        isSourceLoaded: false,
      });
      expect(recovered).toHaveBeenCalledTimes(1);
    });
  });

  describe("tap hits", () => {
    it("asks only for layers the style still has, and not at all when it has none", async () => {
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      adapter.setFeatureLayer("pts", [POINT]);
      adapter.setShapeLayer("area", SHAPES);
      adapter.featuresAt({ x: 10, y: 10 });
      const asked = map
        .callsOf("queryRenderedFeatures")
        .map((call) => call.args);
      expect(asked.length).toBeGreaterThan(0);
      for (const [, options] of asked) {
        for (const layer of (options as { layers: string[] }).layers) {
          expect(map.getLayer(layer)).toBeDefined();
        }
      }
      map.styleLayers = [];
      map.calls.length = 0;
      adapter.featuresAt({ x: 10, y: 10 });
      expect(map.callsOf("queryRenderedFeatures")).toEqual([]);
    });

    it("emits a feature tap before the click, and none after the layer is removed", async () => {
      const { adapter, map } = await mountedWithLog();
      map.fire("style.load");
      adapter.setFeatureLayer("pts", [POINT]);
      const order: string[] = [];
      adapter.on("featureClick", () => order.push("featureClick"));
      adapter.on("click", () => order.push("click"));
      simulateFeatureHits(map, [{ layerId: "pts", featureId: "a" }]);
      expect(order).toEqual(["featureClick", "click"]);
      adapter.removeLayer("pts");
      order.length = 0;
      map.fire("click", {
        point: { x: 5, y: 5 },
        lngLat: { lng: 0, lat: 0 },
      });
      expect(order).toEqual(["click"]);
    });
  });

  describe("destroy", () => {
    it("leaves the engine's layers to the engine, draws nothing more and ignores later calls", async () => {
      const { adapter, map, log } = await mountedWithLog();
      map.fire("style.load");
      adapter.setShapeLayer("area", SHAPES);
      adapter.destroy();
      log.length = 0;
      adapter.setShapeLayer("late", SHAPES);
      adapter.removeLayer("area");
      adapter.removeLayer("late");
      expect(log).toEqual([]);
      expect(adapter.featuresAt({ x: 1, y: 1 })).toEqual([]);
    });
  });
});
