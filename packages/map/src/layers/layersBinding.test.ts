// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeLayerCatalog,
  FakeMapAdapter,
  FakeMessageCatalog,
  type FeedLayerDefinition,
  type LayerDefinition,
  SAMPLE_AREA_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  SAMPLE_LAYERS,
  SAMPLE_LINE_LAYER,
  SAMPLE_QUERY_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_VECTOR_LAYER,
  type ShapeStyle,
  sampleArea,
  sampleLine,
  samplePoint,
} from "@mapcairn/core";
import { tokenValues } from "@mapcairn/theme";
import { describe, expect, it, vi } from "vitest";
import { mountLayersBinding } from "../element/mapBindingsTestHarness";
import type { DataLayers } from "./dataLayers";
import { VIEW_SETTLE_MS } from "./mapDataLayersBinding";

const NOW = Date.UTC(2026, 10, 9, 12);

function setup(
  props: {
    ignoreTaps?: boolean;
    definitions?: readonly LayerDefinition[];
    /** Start with no map engine yet, as before the map has started. */
    mapless?: boolean;
  } = {},
) {
  const services = createFakeServices({
    layers: new FakeLayerCatalog(props.definitions ?? SAMPLE_LAYERS),
  });
  const adapter = new FakeMapAdapter();
  const onFeatureClick = vi.fn();
  const binding = mountLayersBinding({
    services,
    adapter: props.mapless ? null : adapter,
    now: () => NOW,
    onFeatureClick,
    ignoreTaps: props.ignoreTaps,
  });
  return {
    adapter,
    layers: binding.layers,
    /** Changes whether the app says taps mean something else. */
    setIgnoreTaps: binding.setIgnoreTaps,
    unmount: binding.unmount,
    onFeatureClick,
    source: services.fakes.layerSource,
  };
}

describe("the layers binding", () => {
  it("draws nothing while every layer is off", () => {
    const { adapter } = setup();
    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("draws a layer once when it is turned on, and leaves nothing on the map after unmount", () => {
    const { adapter, layers, unmount } = setup();
    const draw = vi.spyOn(adapter, "setTileLayer");
    layers().setEnabled("sample-imagery", true);
    expect(adapter.drawnLayers().map(({ id }) => id)).toEqual([
      "sample-imagery",
    ]);
    expect(draw).toHaveBeenCalledTimes(1);
    unmount();
    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("draws a feed layer's points once they load, styled from the definition", async () => {
    const { adapter, layers, source } = setup();
    source.setFeatures("sample-alerts", [
      samplePoint("a", { level: "Orange" }),
      samplePoint("b", { level: "Red" }),
    ]);
    layers().setEnabled("sample-alerts", true);
    await vi.waitFor(() =>
      expect(adapter.drawnLayers()).toEqual([
        { id: "sample-alerts", kind: "features", count: 2 },
      ]),
    );
    expect(adapter.featuresOf("sample-alerts")?.[0]).toMatchObject({
      color: tokenValues.dataPalette.orange,
      shape: "square",
    });
  });

  it("draws a polygon layer with each polygon's look and label, and a line layer as lines", async () => {
    const { adapter, layers, source } = setup({
      definitions: [SAMPLE_AREA_LAYER, SAMPLE_LINE_LAYER],
    });
    source.setFeatures("sample-areas", [
      sampleArea("p", { title: "Paris", density: 250 }),
    ]);
    source.setFeatures("sample-lines", [sampleLine("r", { kind: "main" })]);
    layers().setEnabled("sample-areas", true);
    layers().setEnabled("sample-lines", true);
    await vi.waitFor(() =>
      expect(adapter.drawnLayers()).toEqual([
        { id: "sample-areas", kind: "styled", geometry: "area", count: 1 },
        { id: "sample-lines", kind: "styled", geometry: "line", count: 1 },
      ]),
    );
    expect(adapter.styledShapesOf("sample-areas")?.shapes[0]).toMatchObject({
      id: "p",
      label: "Paris",
      look: {
        color: tokenValues.dataPalette["ordinal-5"],
        pattern: "crosshatch",
      },
    });
    layers().setEnabled("sample-areas", false);
    expect(adapter.drawnLayers().map((layer) => layer.id)).toEqual([
      "sample-lines",
    ]);
  });

  it("selects a polygon when it is tapped", async () => {
    const { adapter, layers, source } = setup({
      definitions: [SAMPLE_AREA_LAYER],
    });
    source.setFeatures("sample-areas", [sampleArea("p", { density: 10 })]);
    layers().setEnabled("sample-areas", true);
    await vi.waitFor(() => expect(adapter.drawnLayers()).toHaveLength(1));
    adapter.simulateFeatureClick("sample-areas", "p");
    expect(layers().selected?.feature.id).toBe("p");
  });

  it("opens a list when a tap finds several features, and a card when it finds one", async () => {
    const { adapter, layers, source } = setup({
      definitions: [SAMPLE_AREA_LAYER, SAMPLE_FEED_LAYER],
    });
    source.setFeatures("sample-areas", [sampleArea("p", { density: 10 })]);
    source.setFeatures("sample-points", [samplePoint("a")]);
    layers().setEnabled("sample-areas", true);
    layers().setEnabled("sample-points", true);
    await vi.waitFor(() => expect(adapter.drawnLayers()).toHaveLength(2));
    adapter.simulateFeatureHits([
      { layerId: "sample-points", featureId: "a" },
      { layerId: "sample-areas", featureId: "p" },
    ]);
    expect(layers().selected).toBeNull();
    expect(layers().choices?.map((item) => item.feature.id)).toEqual([
      "a",
      "p",
    ]);
    adapter.simulateFeatureClick("sample-areas", "p");
    expect(layers().choices).toBeNull();
    expect(layers().selected?.feature.id).toBe("p");
  });

  describe("query layers", () => {
    it("reports the view when a query layer is turned on, and again once the map settles", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const { adapter, layers, source } = setup({
          definitions: [SAMPLE_QUERY_LAYER],
        });
        source.setFeatures("sample-query", [samplePoint("a")]);
        adapter.setView({ center: { lat: 48.85, lng: 2.35 }, zoom: 12 });
        layers().setEnabled("sample-query", true);
        await vi.waitFor(() => expect(source.requests).toHaveLength(1));
        // A burst of moves asks once, after the map stops.
        adapter.setView({ center: { lat: 10, lng: 20 } });
        adapter.setView({ center: { lat: 10.1, lng: 20.1 } });
        adapter.setView({ center: { lat: 10.2, lng: 20.2 } });
        expect(source.requests).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(VIEW_SETTLE_MS + 50);
        await vi.waitFor(() => expect(source.requests).toHaveLength(2));
        expect(source.requests[1]?.url).not.toBe(source.requests[0]?.url);
      } finally {
        vi.useRealTimers();
      }
    });

    it("listens to the map only while a query layer is on", () => {
      const { adapter, layers } = setup({ definitions: [SAMPLE_QUERY_LAYER] });
      const bounds = vi.spyOn(adapter, "getBounds");
      expect(bounds).not.toHaveBeenCalled();
      layers().setEnabled("sample-query", true);
      expect(bounds).toHaveBeenCalledTimes(1);
      layers().setEnabled("sample-query", false);
      adapter.setView({ center: { lat: 1, lng: 1 } });
      expect(bounds).toHaveBeenCalledTimes(1);
    });
  });

  describe("layers with a zoom window", () => {
    it("reports the view for a vector tile layer with a window, so it can say which way to zoom", () => {
      const { adapter, layers } = setup({ definitions: [SAMPLE_VECTOR_LAYER] });
      adapter.setView({ zoom: 1 });
      layers().setEnabled("sample-districts", true);
      expect(layers().layers[0]?.status).toEqual({
        kind: "zoom-in",
        level: 2,
      });
    });

    it("does not listen to the map for layers with no window to compare it with", () => {
      const {
        minZoom: _min,
        maxZoom: _max,
        ...unwindowed
      } = SAMPLE_VECTOR_LAYER;
      const { adapter, layers } = setup({
        definitions: [unwindowed, SAMPLE_TILE_LAYER],
      });
      const bounds = vi.spyOn(adapter, "getBounds");
      layers().setEnabled("sample-districts", true);
      layers().setEnabled("sample-imagery", true);
      expect(bounds).not.toHaveBeenCalled();
    });
  });

  it("draws a heatmap from its points and follows its controls", async () => {
    const { adapter, layers, source } = setup({
      definitions: [SAMPLE_HEATMAP_LAYER],
    });
    source.setFeatures("sample-heat", [
      samplePoint("a", { weight: 2 }),
      samplePoint("b", { weight: 5 }, [2.35, 48.85]),
    ]);
    layers().setEnabled("sample-heat", true);
    await vi.waitFor(() =>
      expect(adapter.drawnLayers()).toEqual([
        { id: "sample-heat", kind: "heatmap", source: "points", count: 2 },
      ]),
    );
    expect(adapter.heatmapOf("sample-heat")?.style).toMatchObject({
      radius: 20,
      intensity: 1,
    });
    expect(adapter.opacityOf("sample-heat")).toBe(0.8);
    layers().setControl("sample-heat", "radius", "50");
    layers().setControl("sample-heat", "opacity", "0.4");
    expect(adapter.heatmapOf("sample-heat")?.style).toMatchObject({
      radius: 50,
    });
    expect(adapter.opacityOf("sample-heat")).toBe(0.4);
  });

  it("draws a vector tile layer and its heatmap source layers, and removes them together", () => {
    const { adapter, layers } = setup({ definitions: [SAMPLE_VECTOR_LAYER] });
    layers().setEnabled("sample-districts", true);
    expect(adapter.drawnLayers()).toEqual([
      {
        id: "sample-districts",
        kind: "vector",
        tiles: "https://vector.test/{z}/{x}/{y}.pbf",
        sourceLayers: ["areas", "roads"],
      },
      {
        id: "sample-districts:heatmap:2",
        kind: "heatmap",
        source: "vector",
        count: 0,
      },
    ]);
    layers().setEnabled("sample-districts", false);
    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("removes every layer a batch turns off in one update, once each, and redraws none that stay", async () => {
    const { adapter, layers, source } = setup();
    source.setFeatures("sample-points", [samplePoint("a")]);
    source.setFeatures("sample-alerts", [samplePoint("b")]);
    layers().setEnabled("sample-points", true);
    layers().setEnabled("sample-alerts", true);
    layers().setEnabled("sample-imagery", true);
    await vi.waitFor(() => expect(adapter.drawnLayers()).toHaveLength(3));
    const removeLayer = vi.spyOn(adapter, "removeLayer");
    const setFeatureLayer = vi.spyOn(adapter, "setFeatureLayer");
    const setTileLayer = vi.spyOn(adapter, "setTileLayer");
    layers().turnOff(["sample-points", "sample-alerts", "sample-imagery"]);
    expect(adapter.drawnLayers()).toEqual([]);
    expect(removeLayer.mock.calls.map(([id]) => id).sort()).toEqual([
      "sample-alerts",
      "sample-imagery",
      "sample-points",
    ]);
    expect(setFeatureLayer).not.toHaveBeenCalled();
    expect(setTileLayer).not.toHaveBeenCalled();
  });

  it("draws the layers an Undo turns back on", async () => {
    const { adapter, layers, source } = setup();
    source.setFeatures("sample-alerts", [samplePoint("b")]);
    layers().setEnabled("sample-alerts", true);
    layers().setEnabled("sample-imagery", true);
    await vi.waitFor(() => expect(adapter.drawnLayers()).toHaveLength(2));
    layers().turnOff(["sample-alerts", "sample-imagery"]);
    layers().undoTurnOff();
    await vi.waitFor(() => expect(adapter.drawnLayers()).toHaveLength(2));
  });

  it("hands a tile layer's bounds to the map, so it never asks for a tile outside them", () => {
    const { adapter, layers } = setup();
    const setTileLayer = vi.spyOn(adapter, "setTileLayer");
    layers().setEnabled("sample-imagery", true);
    expect(setTileLayer).toHaveBeenCalledWith(
      "sample-imagery",
      expect.objectContaining({ bounds: [-180, -60, 180, 85] }),
    );
  });

  it("draws a tile layer with its URL and opacity, and follows its controls", () => {
    const { adapter, layers } = setup();
    layers().setEnabled("sample-imagery", true);
    expect(adapter.drawnLayers()).toEqual([
      {
        id: "sample-imagery",
        kind: "tiles",
        tiles: "https://tiles.test/2026-11-08/{z}/{y}/{x}.jpg",
      },
    ]);
    expect(adapter.opacityOf("sample-imagery")).toBe(0.8);
    layers().setControl("sample-imagery", "opacity", "0.5");
    layers().setControl("sample-imagery", "date", "2026-01-02");
    expect(adapter.drawnLayers()).toEqual([
      {
        id: "sample-imagery",
        kind: "tiles",
        tiles: "https://tiles.test/2026-01-02/{z}/{y}/{x}.jpg",
      },
    ]);
    expect(adapter.opacityOf("sample-imagery")).toBe(0.5);
  });

  describe("a tile layer the map found no tiles for", () => {
    it("shows the layer's status when the map reports it, for the tiles it drew", () => {
      const { adapter, layers } = setup();
      layers().setEnabled("sample-imagery", true);
      adapter.simulateTileLayerFailure("sample-imagery");
      expect(
        layers().layers.find((item) => item.definition.id === "sample-imagery")
          ?.status,
      ).toEqual({ kind: "tiles-unavailable" });
    });

    it("clears when the layer's tiles change, and shows again when the map reports the new ones", () => {
      const { adapter, layers } = setup();
      layers().setEnabled("sample-imagery", true);
      adapter.simulateTileLayerFailure("sample-imagery");
      layers().setControl("sample-imagery", "date", "2026-01-02");
      const status = () =>
        layers().layers.find((item) => item.definition.id === "sample-imagery")
          ?.status.kind;
      expect(status()).toBe("on");
      adapter.simulateTileLayerFailure("sample-imagery");
      expect(status()).toBe("tiles-unavailable");
    });

    it("clears when the map says a tile of the layer loaded after it", () => {
      const { adapter, layers } = setup();
      layers().setEnabled("sample-imagery", true);
      adapter.simulateTileLayerFailure("sample-imagery");
      const status = () =>
        layers().layers.find((item) => item.definition.id === "sample-imagery")
          ?.status.kind;
      adapter.simulateTileLayerRecovery("sample-imagery");
      expect(status()).toBe("on");
    });
  });

  describe("a tile layer the map found slow", () => {
    const status = (layers: () => DataLayers) =>
      layers().layers.find((item) => item.definition.id === "sample-imagery")
        ?.status.kind;

    it("shows the slow status when the map reports it, and clears it when a tile loads", () => {
      const { adapter, layers } = setup();
      layers().setEnabled("sample-imagery", true);
      adapter.simulateTileLayerSlow("sample-imagery");
      expect(status(layers)).toBe("tiles-slow");
      adapter.simulateTileLayerRecovery("sample-imagery");
      expect(status(layers)).toBe("on");
    });

    it("clears when the layer's tiles change, and shows again when the map reports the new ones", () => {
      const { adapter, layers } = setup();
      layers().setEnabled("sample-imagery", true);
      adapter.simulateTileLayerSlow("sample-imagery");
      layers().setControl("sample-imagery", "date", "2026-01-02");
      expect(status(layers)).toBe("on");
      adapter.simulateTileLayerSlow("sample-imagery");
      expect(status(layers)).toBe("tiles-slow");
    });
  });

  it("removes a layer from the map when it is turned off, and everything on unmount", async () => {
    const { adapter, layers, source, unmount } = setup();
    source.setFeatures("sample-points", [samplePoint("a")]);
    layers().setEnabled("sample-imagery", true);
    layers().setEnabled("sample-points", true);
    await vi.waitFor(() => expect(adapter.drawnLayers()).toHaveLength(2));
    layers().setEnabled("sample-imagery", false);
    expect(adapter.drawnLayers().map((layer) => layer.id)).toEqual([
      "sample-points",
    ]);
    unmount();
    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("selects a tapped point and asks the app to show its card", async () => {
    const { adapter, layers, source, onFeatureClick } = setup();
    source.setFeatures("sample-points", [samplePoint("a")]);
    layers().setEnabled("sample-points", true);
    await vi.waitFor(() => expect(adapter.drawnLayers()).toHaveLength(1));
    adapter.simulateFeatureClick("sample-points", "a");
    expect(layers().selected?.feature.id).toBe("a");
    expect(layers().focusRequest).toBe(1);
    expect(onFeatureClick).toHaveBeenCalledWith({
      layerId: "sample-points",
      featureId: "a",
      hits: [{ layerId: "sample-points", featureId: "a" }],
    });
  });

  it("ignores taps while the app says so (measuring)", async () => {
    const { adapter, layers, source, onFeatureClick } = setup({
      ignoreTaps: true,
    });
    source.setFeatures("sample-points", [samplePoint("a")]);
    layers().setEnabled("sample-points", true);
    await vi.waitFor(() => expect(adapter.drawnLayers()).toHaveLength(1));
    adapter.simulateFeatureClick("sample-points", "a");
    expect(layers().selected).toBeNull();
    expect(onFeatureClick).not.toHaveBeenCalled();
  });

  describe("a tap on a raster layer in flight", () => {
    const TAP = { position: { lat: -33.9, lng: 18.4 }, zoom: 10 };

    function holdATap() {
      const view = setup({
        definitions: [SAMPLE_FEED_LAYER, SAMPLE_IDENTIFY_LAYER],
      });
      view.source.setFeatures("sample-points", [samplePoint("a")]);
      view.source.setIdentified("sample-flood", [samplePoint("flood")]);
      const release = view.source.holdIdentify("sample-flood");
      view.layers().setEnabled("sample-points", true);
      view.layers().setEnabled("sample-flood", true);
      const pending = view.layers().identifyAt(TAP);
      return { ...view, pending: () => pending, release };
    }

    it("is canceled when taps start to mean something else", async () => {
      const view = holdATap();
      view.setIgnoreTaps(true);
      expect(view.layers().identifying).toBe(false);
      view.release();
      expect(await view.pending()).toBeNull();
      expect(view.layers().selected).toBeNull();
    });

    it("is canceled by a tap on a drawn feature, so its late answer cannot replace that card", async () => {
      const view = holdATap();
      await vi.waitFor(() =>
        expect(view.adapter.drawnLayers().map((layer) => layer.id)).toContain(
          "sample-points",
        ),
      );
      view.adapter.simulateFeatureClick("sample-points", "a");
      expect(view.layers().selected?.feature.id).toBe("a");
      view.release();
      expect(await view.pending()).toBeNull();
      expect(view.layers().selected?.feature.id).toBe("a");
    });
  });

  it("draws an affected area while it is shown", async () => {
    const { adapter, layers, source } = setup();
    source.setFeatures("sample-alerts", [
      samplePoint("e", { area: "https://alerts.test/a" }),
    ]);
    source.setDetail("sample-alerts", [
      {
        id: "s",
        geometry: {
          type: "LineString",
          coordinates: [
            [0, 0],
            [1, 1],
          ],
        },
        fields: {},
      },
    ]);
    layers().setEnabled("sample-alerts", true);
    await vi.waitFor(() => expect(adapter.drawnLayers()).toHaveLength(1));
    layers().showDetail("sample-alerts", "e");
    await vi.waitFor(() =>
      expect(adapter.drawnLayers()).toContainEqual({
        id: ":detail",
        kind: "shapes",
        count: 1,
      }),
    );
    layers().hideDetail();
    expect(adapter.drawnLayers().map((layer) => layer.id)).toEqual([
      "sample-alerts",
    ]);
  });

  it("draws a tile layer with no opacity control at full opacity", () => {
    const opaque: LayerDefinition = {
      ...SAMPLE_TILE_LAYER,
      controls: SAMPLE_TILE_LAYER.controls.filter(
        (control) => control.kind !== "opacity",
      ),
    };
    const { adapter, layers } = setup({ definitions: [opaque] });
    layers().setEnabled(opaque.id, true);
    expect(adapter.opacityOf("sample-imagery")).toBe(1);
  });

  it("waits for the map before it draws or listens", async () => {
    const { adapter, layers, source } = setup({ mapless: true });
    source.setFeatures("sample-points", [samplePoint("a")]);
    layers().setEnabled("sample-points", true);
    await vi.waitFor(() =>
      expect(layers().layers[0]?.features).toHaveLength(1),
    );
    layers().select("sample-points", "a");
    expect(adapter.drawnLayers()).toEqual([]);
  });
});

describe("the layers binding's language", () => {
  it("draws a polygon layer's labels again when the language changes, because a figure is written for the language", async () => {
    const definition: FeedLayerDefinition<ShapeStyle> = {
      ...SAMPLE_AREA_LAYER,
      style: {
        ...SAMPLE_AREA_LAYER.style,
        label: { template: "{density|number}", minZoom: 3 },
      },
    };
    const services = createFakeServices({
      layers: new FakeLayerCatalog([definition]),
    });
    const adapter = new FakeMapAdapter();
    services.fakes.layerSource.setFeatures("sample-areas", [
      sampleArea("p", { title: "Paris", density: 1234567 }),
    ]);
    const binding = mountLayersBinding({
      services,
      adapter,
      messages: new FakeMessageCatalog(),
      now: () => NOW,
    });
    binding.layers().setEnabled("sample-areas", true);
    await vi.waitFor(() =>
      expect(adapter.styledShapesOf("sample-areas")?.shapes[0]?.label).toBe(
        "1,234,567",
      ),
    );
    binding.setMessages(new FakeMessageCatalog({ language: "de" }));
    await vi.waitFor(() =>
      expect(adapter.styledShapesOf("sample-areas")?.shapes[0]?.label).toBe(
        "1.234.567",
      ),
    );
  });

  it("leaves a point layer alone when the language changes, because its markers carry no words", async () => {
    const services = createFakeServices({
      layers: new FakeLayerCatalog([SAMPLE_FEED_LAYER]),
    });
    const adapter = new FakeMapAdapter();
    const draw = vi.spyOn(adapter, "setFeatureLayer");
    services.fakes.layerSource.setFeatures("sample-points", [samplePoint("a")]);
    const binding = mountLayersBinding({
      services,
      adapter,
      messages: new FakeMessageCatalog(),
      now: () => NOW,
    });
    binding.layers().setEnabled("sample-points", true);
    await vi.waitFor(() => expect(draw).toHaveBeenCalledTimes(1));
    binding.setMessages(new FakeMessageCatalog({ language: "de" }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(draw).toHaveBeenCalledTimes(1);
  });
});
