// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeLayerCatalogue,
  FakeMapAdapter,
  FakeMessageCatalogue,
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
import { act, render, waitFor } from "@testing-library/react";
import { StrictMode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { testMapContext } from "../chrome/MapChrome/chromeTestHarness";
import { MapContext } from "../host";
import { ServicesProvider } from "../services";
import { LiveRegionProvider } from "../ui/LiveRegion";
import { MapDataLayers, SelectionMarker } from "./MapDataLayers";
import { VIEW_SETTLE_MS } from "./mapDataLayersBinding";
import {
  type DataLayers,
  useDataLayersOf,
  useDataLayersSession,
} from "./useDataLayers";

const NOW = Date.UTC(2026, 10, 9, 12);

function setup(
  props: {
    ignoreTaps?: boolean;
    definitions?: readonly LayerDefinition[];
    /** Render with no map engine yet, as before the map has started. */
    mapless?: boolean;
  } = {},
) {
  const services = createFakeServices({
    layers: new FakeLayerCatalogue(props.definitions ?? SAMPLE_LAYERS),
  });
  const adapter = new FakeMapAdapter();
  const onFeatureTap = vi.fn();
  const handle: { current: DataLayers | null } = { current: null };
  const ignore: { set: (ignoring: boolean) => void } = { set: () => {} };
  function Harness() {
    const session = useDataLayersSession({ now: () => NOW });
    const layers = useDataLayersOf(session);
    const [ignoreTaps, setIgnoreTaps] = useState(props.ignoreTaps);
    handle.current = layers;
    ignore.set = setIgnoreTaps;
    return (
      <>
        <MapDataLayers
          session={session}
          onFeatureTap={onFeatureTap}
          ignoreTaps={ignoreTaps}
        />
        <svg aria-hidden="true">
          <SelectionMarker layers={layers} />
        </svg>
      </>
    );
  }
  const view = render(
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <MapContext.Provider
          value={testMapContext({ adapter: props.mapless ? null : adapter })}
        >
          <Harness />
        </MapContext.Provider>
      </LiveRegionProvider>
    </ServicesProvider>,
  );
  const layers = () => handle.current as DataLayers;
  return {
    ...view,
    adapter,
    layers,
    /** Changes whether the app says taps mean something else. */
    setIgnoreTaps: (ignoring: boolean) => act(() => ignore.set(ignoring)),
    onFeatureTap,
    source: services.fakes.layerSource,
  };
}

describe("MapDataLayers", () => {
  it("draws nothing while every layer is off", () => {
    const { adapter } = setup();
    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("draws a feed layer's points once they load, styled from the definition", async () => {
    const { adapter, layers, source } = setup();
    source.setFeatures("sample-alerts", [
      samplePoint("a", { level: "Orange" }),
      samplePoint("b", { level: "Red" }),
    ]);
    act(() => layers().setEnabled("sample-alerts", true));
    await waitFor(() =>
      expect(adapter.drawnLayers()).toEqual([
        { id: "sample-alerts", kind: "features", count: 2 },
      ]),
    );
    expect(adapter.featuresOf("sample-alerts")?.[0]).toMatchObject({
      colour: tokenValues.dataPalette.orange,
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
    act(() => layers().setEnabled("sample-areas", true));
    act(() => layers().setEnabled("sample-lines", true));
    await waitFor(() =>
      expect(adapter.drawnLayers()).toEqual([
        { id: "sample-areas", kind: "styled", geometry: "area", count: 1 },
        { id: "sample-lines", kind: "styled", geometry: "line", count: 1 },
      ]),
    );
    expect(adapter.styledShapesOf("sample-areas")?.shapes[0]).toMatchObject({
      id: "p",
      label: "Paris",
      look: {
        colour: tokenValues.dataPalette["ordinal-5"],
        pattern: "crosshatch",
      },
    });
    act(() => layers().setEnabled("sample-areas", false));
    expect(adapter.drawnLayers().map((layer) => layer.id)).toEqual([
      "sample-lines",
    ]);
  });

  it("selects a polygon when it is tapped", async () => {
    const { adapter, layers, source } = setup({
      definitions: [SAMPLE_AREA_LAYER],
    });
    source.setFeatures("sample-areas", [sampleArea("p", { density: 10 })]);
    act(() => layers().setEnabled("sample-areas", true));
    await waitFor(() => expect(adapter.drawnLayers()).toHaveLength(1));
    act(() => adapter.simulateFeatureTap("sample-areas", "p"));
    expect(layers().selected?.feature.id).toBe("p");
  });

  it("opens a list when a tap finds several features, and a card when it finds one", async () => {
    const { adapter, layers, source } = setup({
      definitions: [SAMPLE_AREA_LAYER, SAMPLE_FEED_LAYER],
    });
    source.setFeatures("sample-areas", [sampleArea("p", { density: 10 })]);
    source.setFeatures("sample-points", [samplePoint("a")]);
    act(() => layers().setEnabled("sample-areas", true));
    act(() => layers().setEnabled("sample-points", true));
    await waitFor(() => expect(adapter.drawnLayers()).toHaveLength(2));
    act(() =>
      adapter.simulateFeatureHits([
        { layerId: "sample-points", featureId: "a" },
        { layerId: "sample-areas", featureId: "p" },
      ]),
    );
    expect(layers().selected).toBeNull();
    expect(layers().choices?.map((item) => item.feature.id)).toEqual([
      "a",
      "p",
    ]);
    act(() => adapter.simulateFeatureTap("sample-areas", "p"));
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
        act(() =>
          adapter.setView({ center: { lat: 48.85, lng: 2.35 }, zoom: 12 }),
        );
        act(() => layers().setEnabled("sample-query", true));
        await waitFor(() => expect(source.requests).toHaveLength(1));
        // A burst of moves asks once, after the map stops.
        act(() => {
          adapter.setView({ center: { lat: 10, lng: 20 } });
          adapter.setView({ center: { lat: 10.1, lng: 20.1 } });
          adapter.setView({ center: { lat: 10.2, lng: 20.2 } });
        });
        expect(source.requests).toHaveLength(1);
        await act(async () => {
          await vi.advanceTimersByTimeAsync(VIEW_SETTLE_MS + 50);
        });
        await waitFor(() => expect(source.requests).toHaveLength(2));
        expect(source.requests[1]?.url).not.toBe(source.requests[0]?.url);
      } finally {
        vi.useRealTimers();
      }
    });

    it("listens to the map only while a query layer is on", () => {
      const { adapter, layers } = setup({ definitions: [SAMPLE_QUERY_LAYER] });
      const bounds = vi.spyOn(adapter, "getBounds");
      expect(bounds).not.toHaveBeenCalled();
      act(() => layers().setEnabled("sample-query", true));
      expect(bounds).toHaveBeenCalledTimes(1);
      act(() => layers().setEnabled("sample-query", false));
      act(() => adapter.setView({ center: { lat: 1, lng: 1 } }));
      expect(bounds).toHaveBeenCalledTimes(1);
    });
  });

  describe("layers with a zoom window", () => {
    it("reports the view for a vector tile layer with a window, so it can say which way to zoom", () => {
      const { adapter, layers } = setup({ definitions: [SAMPLE_VECTOR_LAYER] });
      act(() => adapter.setView({ zoom: 1 }));
      act(() => layers().setEnabled("sample-districts", true));
      expect(layers().layers[0]?.status).toEqual({
        kind: "zoom-in",
        level: 2,
      });
    });

    it("does not listen to the map for layers with no window to compare it with", () => {
      const {
        minzoom: _min,
        maxzoom: _max,
        ...unwindowed
      } = SAMPLE_VECTOR_LAYER;
      const { adapter, layers } = setup({
        definitions: [unwindowed, SAMPLE_TILE_LAYER],
      });
      const bounds = vi.spyOn(adapter, "getBounds");
      act(() => layers().setEnabled("sample-districts", true));
      act(() => layers().setEnabled("sample-imagery", true));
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
    act(() => layers().setEnabled("sample-heat", true));
    await waitFor(() =>
      expect(adapter.drawnLayers()).toEqual([
        { id: "sample-heat", kind: "heatmap", source: "points", count: 2 },
      ]),
    );
    expect(adapter.heatmapOf("sample-heat")?.style).toMatchObject({
      radius: 20,
      intensity: 1,
      opacity: 0.8,
    });
    act(() => layers().setControl("sample-heat", "radius", "50"));
    act(() => layers().setControl("sample-heat", "opacity", "0.4"));
    expect(adapter.heatmapOf("sample-heat")?.style).toMatchObject({
      radius: 50,
      opacity: 0.4,
    });
  });

  it("draws a vector tile layer and its heatmap source layers, and removes them together", () => {
    const { adapter, layers } = setup({ definitions: [SAMPLE_VECTOR_LAYER] });
    act(() => layers().setEnabled("sample-districts", true));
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
    act(() => layers().setEnabled("sample-districts", false));
    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("removes every layer a batch turns off in one update, once each, and redraws none that stay", async () => {
    const { adapter, layers, source } = setup();
    source.setFeatures("sample-points", [samplePoint("a")]);
    source.setFeatures("sample-alerts", [samplePoint("b")]);
    act(() => {
      layers().setEnabled("sample-points", true);
      layers().setEnabled("sample-alerts", true);
      layers().setEnabled("sample-imagery", true);
    });
    await waitFor(() => expect(adapter.drawnLayers()).toHaveLength(3));
    const removeLayer = vi.spyOn(adapter, "removeLayer");
    const setFeatureLayer = vi.spyOn(adapter, "setFeatureLayer");
    const setTileLayer = vi.spyOn(adapter, "setTileLayer");
    act(() =>
      layers().turnOff(["sample-points", "sample-alerts", "sample-imagery"]),
    );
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
    act(() => {
      layers().setEnabled("sample-alerts", true);
      layers().setEnabled("sample-imagery", true);
    });
    await waitFor(() => expect(adapter.drawnLayers()).toHaveLength(2));
    act(() => layers().turnOff(["sample-alerts", "sample-imagery"]));
    act(() => layers().undoTurnOff());
    await waitFor(() => expect(adapter.drawnLayers()).toHaveLength(2));
  });

  it("hands a tile layer's bounds to the map, so it never asks for a tile outside them", () => {
    const { adapter, layers } = setup();
    const setTileLayer = vi.spyOn(adapter, "setTileLayer");
    act(() => layers().setEnabled("sample-imagery", true));
    expect(setTileLayer).toHaveBeenCalledWith(
      "sample-imagery",
      expect.objectContaining({ bounds: [-180, -60, 180, 85] }),
    );
  });

  it("draws a tile layer with its URL and opacity, and follows its controls", () => {
    const { adapter, layers } = setup();
    act(() => layers().setEnabled("sample-imagery", true));
    expect(adapter.drawnLayers()).toEqual([
      {
        id: "sample-imagery",
        kind: "tiles",
        tiles: "https://tiles.test/2026-11-08/{z}/{y}/{x}.jpg",
        opacity: 0.8,
      },
    ]);
    act(() => layers().setControl("sample-imagery", "opacity", "0.5"));
    act(() => layers().setControl("sample-imagery", "date", "2026-01-02"));
    expect(adapter.drawnLayers()).toEqual([
      {
        id: "sample-imagery",
        kind: "tiles",
        tiles: "https://tiles.test/2026-01-02/{z}/{y}/{x}.jpg",
        opacity: 0.5,
      },
    ]);
  });

  describe("a tile layer the map found no tiles for", () => {
    it("shows the layer's status when the map reports it, for the tiles it drew", () => {
      const { adapter, layers } = setup();
      act(() => layers().setEnabled("sample-imagery", true));
      act(() => adapter.simulateTileLayerFailure("sample-imagery"));
      expect(
        layers().layers.find((item) => item.definition.id === "sample-imagery")
          ?.status,
      ).toEqual({ kind: "tiles-unavailable" });
    });

    it("clears when the layer's tiles change, and shows again when the map reports the new ones", () => {
      const { adapter, layers } = setup();
      act(() => layers().setEnabled("sample-imagery", true));
      act(() => adapter.simulateTileLayerFailure("sample-imagery"));
      act(() => layers().setControl("sample-imagery", "date", "2026-01-02"));
      const status = () =>
        layers().layers.find((item) => item.definition.id === "sample-imagery")
          ?.status.kind;
      expect(status()).toBe("on");
      act(() => adapter.simulateTileLayerFailure("sample-imagery"));
      expect(status()).toBe("tiles-unavailable");
    });

    it("clears when the map says a tile of the layer loaded after it", () => {
      const { adapter, layers } = setup();
      act(() => layers().setEnabled("sample-imagery", true));
      act(() => adapter.simulateTileLayerFailure("sample-imagery"));
      const status = () =>
        layers().layers.find((item) => item.definition.id === "sample-imagery")
          ?.status.kind;
      act(() => adapter.simulateTileLayerRecovery("sample-imagery"));
      expect(status()).toBe("on");
    });
  });

  describe("a tile layer the map found slow", () => {
    const status = (layers: () => DataLayers) =>
      layers().layers.find((item) => item.definition.id === "sample-imagery")
        ?.status.kind;

    it("shows the slow status when the map reports it, and clears it when a tile loads", () => {
      const { adapter, layers } = setup();
      act(() => layers().setEnabled("sample-imagery", true));
      act(() => adapter.simulateTileLayerSlow("sample-imagery"));
      expect(status(layers)).toBe("tiles-slow");
      act(() => adapter.simulateTileLayerRecovery("sample-imagery"));
      expect(status(layers)).toBe("on");
    });

    it("clears when the layer's tiles change, and shows again when the map reports the new ones", () => {
      const { adapter, layers } = setup();
      act(() => layers().setEnabled("sample-imagery", true));
      act(() => adapter.simulateTileLayerSlow("sample-imagery"));
      act(() => layers().setControl("sample-imagery", "date", "2026-01-02"));
      expect(status(layers)).toBe("on");
      act(() => adapter.simulateTileLayerSlow("sample-imagery"));
      expect(status(layers)).toBe("tiles-slow");
    });
  });

  it("removes a layer from the map when it is turned off, and everything on unmount", async () => {
    const { adapter, layers, source, unmount } = setup();
    source.setFeatures("sample-points", [samplePoint("a")]);
    act(() => layers().setEnabled("sample-imagery", true));
    act(() => layers().setEnabled("sample-points", true));
    await waitFor(() => expect(adapter.drawnLayers()).toHaveLength(2));
    act(() => layers().setEnabled("sample-imagery", false));
    expect(adapter.drawnLayers().map((layer) => layer.id)).toEqual([
      "sample-points",
    ]);
    unmount();
    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("selects a tapped point and asks the app to show its card", async () => {
    const { adapter, layers, source, onFeatureTap } = setup();
    source.setFeatures("sample-points", [samplePoint("a")]);
    act(() => layers().setEnabled("sample-points", true));
    await waitFor(() => expect(adapter.drawnLayers()).toHaveLength(1));
    act(() => adapter.simulateFeatureTap("sample-points", "a"));
    expect(layers().selected?.feature.id).toBe("a");
    expect(layers().focusRequest).toBe(1);
    expect(onFeatureTap).toHaveBeenCalledWith({
      layerId: "sample-points",
      featureId: "a",
      hits: [{ layerId: "sample-points", featureId: "a" }],
    });
  });

  it("ignores taps while the app says so (measuring)", async () => {
    const { adapter, layers, source, onFeatureTap } = setup({
      ignoreTaps: true,
    });
    source.setFeatures("sample-points", [samplePoint("a")]);
    act(() => layers().setEnabled("sample-points", true));
    await waitFor(() => expect(adapter.drawnLayers()).toHaveLength(1));
    act(() => adapter.simulateFeatureTap("sample-points", "a"));
    expect(layers().selected).toBeNull();
    expect(onFeatureTap).not.toHaveBeenCalled();
  });

  describe("a tap on a raster layer in flight", () => {
    const TAP = { latlng: { lat: -33.9, lng: 18.4 }, zoom: 10 };

    function holdATap() {
      const view = setup({
        definitions: [SAMPLE_FEED_LAYER, SAMPLE_IDENTIFY_LAYER],
      });
      view.source.setFeatures("sample-points", [samplePoint("a")]);
      view.source.setIdentified("sample-flood", [samplePoint("flood")]);
      const release = view.source.holdIdentify("sample-flood");
      act(() => view.layers().setEnabled("sample-points", true));
      act(() => view.layers().setEnabled("sample-flood", true));
      let pending!: Promise<unknown>;
      act(() => {
        pending = view.layers().identifyAt(TAP);
      });
      return { ...view, pending: () => pending, release };
    }

    it("is cancelled when taps start to mean something else", async () => {
      const view = holdATap();
      view.setIgnoreTaps(true);
      expect(view.layers().identifying).toBe(false);
      view.release();
      expect(await view.pending()).toBeNull();
      expect(view.layers().selected).toBeNull();
    });

    it("is cancelled by a tap on a drawn feature, so its late answer cannot replace that card", async () => {
      const view = holdATap();
      await waitFor(() =>
        expect(view.adapter.drawnLayers().map((layer) => layer.id)).toContain(
          "sample-points",
        ),
      );
      act(() => view.adapter.simulateFeatureTap("sample-points", "a"));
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
    act(() => layers().setEnabled("sample-alerts", true));
    await waitFor(() => expect(adapter.drawnLayers()).toHaveLength(1));
    act(() => layers().showDetail("sample-alerts", "e"));
    await waitFor(() =>
      expect(adapter.drawnLayers()).toContainEqual({
        id: ":detail",
        kind: "shapes",
        count: 1,
      }),
    );
    act(() => layers().hideDetail());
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
    act(() => layers().setEnabled(opaque.id, true));
    expect(adapter.drawnLayers()).toMatchObject([
      { id: "sample-imagery", opacity: 1 },
    ]);
  });

  it("waits for the map before it draws or listens, and draws no ring without one", async () => {
    const { adapter, layers, source, container } = setup({ mapless: true });
    source.setFeatures("sample-points", [samplePoint("a")]);
    act(() => layers().setEnabled("sample-points", true));
    await waitFor(() => expect(layers().layers[0]?.features).toHaveLength(1));
    act(() => layers().select("sample-points", "a"));
    expect(adapter.drawnLayers()).toEqual([]);
    expect(
      container.querySelector("[data-testid='selection-marker']"),
    ).toBeNull();
  });

  it("outlines the selected polygon or line in the overlay layer, and rings a point", async () => {
    const { container, adapter, layers, source } = setup({
      definitions: [SAMPLE_AREA_LAYER, SAMPLE_LINE_LAYER],
    });
    source.setFeatures("sample-areas", [sampleArea("p", { density: 10 })]);
    source.setFeatures("sample-lines", [sampleLine("r", { kind: "main" })]);
    act(() => layers().setEnabled("sample-areas", true));
    act(() => layers().setEnabled("sample-lines", true));
    await waitFor(() => expect(adapter.drawnLayers()).toHaveLength(2));
    act(() => layers().select("sample-areas", "p"));
    const marker = () =>
      container.querySelector("[data-testid='selection-marker']");
    expect(marker()?.querySelectorAll("path")).toHaveLength(2);
    expect(marker()?.querySelector("circle")).toBeNull();
    const [halo, ring] = [...(marker()?.querySelectorAll("path") ?? [])];
    expect(halo?.getAttribute("d")).toBe(ring?.getAttribute("d"));
    expect(halo?.getAttribute("d")).toMatch(/^M[\d.,-]+( L[\d.,-]+)+ Z$/);
    act(() => layers().select("sample-lines", "r"));
    expect(marker()?.querySelector("path")?.getAttribute("d")).not.toContain(
      "Z",
    );
  });

  it("rings the selected point in the overlay layer", async () => {
    const { container, adapter, layers, source } = setup();
    source.setFeatures("sample-points", [samplePoint("a")]);
    act(() => layers().setEnabled("sample-points", true));
    await waitFor(() => expect(adapter.drawnLayers()).toHaveLength(1));
    expect(
      container.querySelector("[data-testid='selection-marker']"),
    ).toBeNull();
    act(() => layers().select("sample-points", "a"));
    expect(
      container.querySelector("[data-testid='selection-marker']"),
    ).not.toBeNull();
  });
});

describe("MapDataLayers language", () => {
  it("draws a polygon layer's labels again when the language changes, because a figure is written for the language", async () => {
    const definition: FeedLayerDefinition<ShapeStyle> = {
      ...SAMPLE_AREA_LAYER,
      style: {
        ...SAMPLE_AREA_LAYER.style,
        label: { template: "{density|number}", minzoom: 3 },
      },
    };
    const services = createFakeServices({
      layers: new FakeLayerCatalogue([definition]),
    });
    const adapter = new FakeMapAdapter();
    const handle: { current: DataLayers | null } = { current: null };
    function Harness() {
      const session = useDataLayersSession({ now: () => NOW });
      handle.current = useDataLayersOf(session);
      return <MapDataLayers session={session} />;
    }
    const tree = (messages: FakeMessageCatalogue) => (
      <ServicesProvider services={{ ...services, messages }}>
        <LiveRegionProvider>
          <MapContext.Provider value={testMapContext({ adapter })}>
            <Harness />
          </MapContext.Provider>
        </LiveRegionProvider>
      </ServicesProvider>
    );
    services.fakes.layerSource.setFeatures("sample-areas", [
      sampleArea("p", { title: "Paris", density: 1234567 }),
    ]);
    const view = render(tree(new FakeMessageCatalogue()));
    act(() => handle.current?.setEnabled("sample-areas", true));
    await waitFor(() =>
      expect(adapter.styledShapesOf("sample-areas")?.shapes[0]?.label).toBe(
        "1,234,567",
      ),
    );
    view.rerender(tree(new FakeMessageCatalogue({ language: "de" })));
    await waitFor(() =>
      expect(adapter.styledShapesOf("sample-areas")?.shapes[0]?.label).toBe(
        "1.234.567",
      ),
    );
  });

  it("leaves a point layer alone when the language changes, because its markers carry no words", async () => {
    const services = createFakeServices({
      layers: new FakeLayerCatalogue([SAMPLE_FEED_LAYER]),
    });
    const adapter = new FakeMapAdapter();
    const draw = vi.spyOn(adapter, "setFeatureLayer");
    const handle: { current: DataLayers | null } = { current: null };
    function Harness() {
      const session = useDataLayersSession({ now: () => NOW });
      handle.current = useDataLayersOf(session);
      return <MapDataLayers session={session} />;
    }
    const tree = (messages: FakeMessageCatalogue) => (
      <ServicesProvider services={{ ...services, messages }}>
        <LiveRegionProvider>
          <MapContext.Provider value={testMapContext({ adapter })}>
            <Harness />
          </MapContext.Provider>
        </LiveRegionProvider>
      </ServicesProvider>
    );
    services.fakes.layerSource.setFeatures("sample-points", [samplePoint("a")]);
    const view = render(tree(new FakeMessageCatalogue()));
    act(() => handle.current?.setEnabled("sample-points", true));
    await waitFor(() => expect(draw).toHaveBeenCalledTimes(1));
    view.rerender(tree(new FakeMessageCatalogue({ language: "de" })));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(draw).toHaveBeenCalledTimes(1);
  });
});

describe("MapDataLayers in StrictMode", () => {
  it("draws a layer once it is turned on, listens once, and leaves nothing on the map after unmount", () => {
    const services = createFakeServices({
      layers: new FakeLayerCatalogue(SAMPLE_LAYERS),
    });
    const adapter = new FakeMapAdapter();
    const draw = vi.spyOn(adapter, "setTileLayer");
    const handle: { current: DataLayers | null } = { current: null };
    function Harness() {
      const session = useDataLayersSession({ now: () => NOW });
      handle.current = useDataLayersOf(session);
      return <MapDataLayers session={session} />;
    }
    const view = render(
      <StrictMode>
        <ServicesProvider services={services}>
          <LiveRegionProvider>
            <MapContext.Provider value={testMapContext({ adapter })}>
              <Harness />
            </MapContext.Provider>
          </LiveRegionProvider>
        </ServicesProvider>
      </StrictMode>,
    );
    act(() => handle.current?.setEnabled("sample-imagery", true));
    expect(adapter.drawnLayers().map(({ id }) => id)).toEqual([
      "sample-imagery",
    ]);
    expect(draw).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(adapter.drawnLayers()).toEqual([]);
  });
});
