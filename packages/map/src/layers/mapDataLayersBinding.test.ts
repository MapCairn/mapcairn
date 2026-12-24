// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  FakeMapAdapter,
  FakeMessageCatalog,
  type FeedLayerDefinition,
  type LayerDefinition,
  type LayersUrlState,
  SAMPLE_AREA_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  SAMPLE_QUERY_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_VECTOR_LAYER,
  type ShapeStyle,
  sampleArea,
  samplePoint,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDataLayersHarness, NOW } from "./dataLayersHarness";
import { createDataLayersSession } from "./dataLayersSession";
import {
  createMapDataLayersBinding,
  type MapDataLayersOptions,
  VIEW_SETTLE_MS,
} from "./mapDataLayersBinding";

const IMAGERY = SAMPLE_TILE_LAYER.id;
const QUERY = SAMPLE_QUERY_LAYER.id;
const AREAS = SAMPLE_AREA_LAYER.id;

function setup(
  definitions: readonly LayerDefinition[] = [SAMPLE_TILE_LAYER],
  initial?: LayersUrlState,
) {
  const harness = createDataLayersHarness(definitions);
  const { services } = harness;
  const session = createDataLayersSession({
    catalog: services.layers,
    layerSource: services.fakes.layerSource,
    initial,
    now: () => NOW,
    announce: () => harness.announce,
    isOffline: () => false,
  });
  const stopSession = session.connect();
  const adapter = new FakeMapAdapter();
  const options: MapDataLayersOptions = {
    messages: services.messages,
    formatters: createFormatterRegistry(),
    ignoreTaps: false,
  };
  return {
    adapter,
    session,
    options,
    source: services.fakes.layerSource,
    bind: (given: MapDataLayersOptions = options) =>
      createMapDataLayersBinding(adapter, session, given),
    stopSession,
  };
}

const drawnIds = (adapter: FakeMapAdapter) =>
  adapter.drawnLayers().map(({ id }) => id);

afterEach(() => {
  vi.useRealTimers();
});

describe("createMapDataLayersBinding", () => {
  it("draws a layer once it is turned on, and takes it away when it is turned off", () => {
    const { adapter, session, bind } = setup();
    bind();
    expect(drawnIds(adapter)).toEqual([]);
    session.setEnabled(IMAGERY, true);
    expect(drawnIds(adapter)).toEqual([IMAGERY]);
    session.setEnabled(IMAGERY, false);
    expect(drawnIds(adapter)).toEqual([]);
  });

  it("draws the layers that are already on when it starts", () => {
    const { adapter, session, bind } = setup();
    session.setEnabled(IMAGERY, true);
    expect(drawnIds(adapter)).toEqual([]);
    bind();
    expect(drawnIds(adapter)).toEqual([IMAGERY]);
  });

  describe("the order of the layers", () => {
    const FLOOD = SAMPLE_IDENTIFY_LAYER.id;
    const both = [SAMPLE_TILE_LAYER, SAMPLE_IDENTIFY_LAYER];

    it("draws the layers in the order of the link, bottom first, whichever it is", () => {
      for (const enabled of [
        [IMAGERY, FLOOD],
        [FLOOD, IMAGERY],
      ]) {
        const { adapter, bind, stopSession } = setup(both, {
          enabled,
          controls: {},
        });
        bind();
        expect(drawnIds(adapter)).toEqual(enabled);
        stopSession();
      }
    });

    it("draws a layer that is turned on above the layers of its kind that are on", () => {
      const { adapter, session, bind } = setup(both);
      bind();
      session.setEnabled(FLOOD, true);
      session.setEnabled(IMAGERY, true);
      expect(drawnIds(adapter)).toEqual([FLOOD, IMAGERY]);
    });

    it("sets the order once for a change, and not again when the view moves", () => {
      const { adapter, session, bind } = setup(both);
      const order = vi.spyOn(adapter, "setLayerOrder");
      bind();
      session.setEnabled(IMAGERY, true);
      expect(order).toHaveBeenCalledTimes(1);
      session.setView({ west: 1, south: 1, east: 2, north: 2 }, 5);
      session.setView({ west: 3, south: 3, east: 4, north: 4 }, 6);
      expect(order).toHaveBeenCalledTimes(1);
      session.setEnabled(FLOOD, true);
      expect(order).toHaveBeenCalledTimes(2);
    });
  });

  describe("telling layers the view", () => {
    it("reports it at once when a query layer is on, then once the map has been still for the settle time and not before", () => {
      vi.useFakeTimers();
      const { adapter, session, bind } = setup([SAMPLE_QUERY_LAYER]);
      bind();
      session.setEnabled(QUERY, true);
      const first = session.getSnapshot().state.view;
      expect(first).not.toBeNull();
      adapter.setView({ center: { lat: 10, lng: 20 } });
      adapter.setView({ center: { lat: 11, lng: 21 } });
      vi.advanceTimersByTime(VIEW_SETTLE_MS - 1);
      expect(session.getSnapshot().state.view).toBe(first);
      vi.advanceTimersByTime(1);
      expect(session.getSnapshot().state.view?.area).toEqual(
        adapter.getBounds(),
      );
      expect(session.getSnapshot().state.view).not.toEqual(first);
    });

    it("starts the settle time again with each move", () => {
      vi.useFakeTimers();
      const { adapter, session, bind } = setup([SAMPLE_QUERY_LAYER]);
      bind();
      session.setEnabled(QUERY, true);
      const first = session.getSnapshot().state.view;
      adapter.setView({ center: { lat: 10, lng: 20 } });
      vi.advanceTimersByTime(VIEW_SETTLE_MS - 1);
      adapter.setView({ center: { lat: 11, lng: 21 } });
      vi.advanceTimersByTime(VIEW_SETTLE_MS - 1);
      expect(session.getSnapshot().state.view).toBe(first);
      vi.advanceTimersByTime(1);
      expect(session.getSnapshot().state.view).not.toBe(first);
    });

    it("does not listen to the map while no layer needs the view", () => {
      vi.useFakeTimers();
      const { adapter, session, bind } = setup([
        SAMPLE_QUERY_LAYER,
        SAMPLE_TILE_LAYER,
      ]);
      bind();
      session.setEnabled(IMAGERY, true);
      adapter.setView({ center: { lat: 10, lng: 20 } });
      expect(vi.getTimerCount()).toBe(0);
      expect(session.getSnapshot().state.view).toBeNull();
      session.setEnabled(QUERY, true);
      session.setEnabled(QUERY, false);
      adapter.setView({ center: { lat: 11, lng: 21 } });
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  it("hands the session a vector layer's tiles in another format, which the engine reports", () => {
    const { adapter, session, bind } = setup([SAMPLE_VECTOR_LAYER]);
    bind();
    session.setEnabled(SAMPLE_VECTOR_LAYER.id, true);
    adapter.simulateTileFormatFailure(SAMPLE_VECTOR_LAYER.id);
    expect(
      session.getSnapshot().state.tilesWrongFormat[SAMPLE_VECTOR_LAYER.id],
    ).toEqual(expect.any(String));
  });

  it("hands on the tile reports of a heatmap as those of its layer", () => {
    const { adapter, session, bind } = setup([SAMPLE_VECTOR_LAYER]);
    bind();
    session.setEnabled(SAMPLE_VECTOR_LAYER.id, true);
    const heatmap = drawnIds(adapter).find((id) => id.includes(":heatmap:"));
    expect(heatmap).toBeDefined();
    adapter.simulateTileFormatFailure(heatmap as string);
    const state = () => session.getSnapshot().state;
    expect(state().tilesWrongFormat[SAMPLE_VECTOR_LAYER.id]).toEqual(
      expect.any(String),
    );
    adapter.simulateTileLayerRecovery(heatmap as string);
    expect(state().tilesWrongFormat).toEqual({});
  });

  it("hands on slow and missing tiles of a heatmap as those of its layer", () => {
    const { adapter, session, bind } = setup([SAMPLE_VECTOR_LAYER]);
    const heard = vi.spyOn(adapter, "on");
    bind();
    session.setEnabled(SAMPLE_VECTOR_LAYER.id, true);
    const layerId = drawnIds(adapter).find((id) => id.includes(":heatmap:"));
    const tiles = SAMPLE_VECTOR_LAYER.source.tiles;
    const report = (type: string) =>
      heard.mock.calls
        .filter(([name]) => name === type)
        .forEach(([, listener]) => {
          (listener as (event: unknown) => void)({ layerId, tiles });
        });
    const state = () => session.getSnapshot().state;
    report("tileLayerSlow");
    expect(Object.keys(state().tilesSlow)).toEqual([SAMPLE_VECTOR_LAYER.id]);
    report("tileLayerUnavailable");
    expect(Object.keys(state().tilesUnavailable)).toEqual([
      SAMPLE_VECTOR_LAYER.id,
    ]);
  });

  it("hands the session each tile report the map makes for a tile layer", () => {
    const { adapter, session, bind } = setup();
    bind();
    session.setEnabled(IMAGERY, true);
    const state = () => session.getSnapshot().state;
    adapter.simulateTileLayerSlow(IMAGERY);
    expect(state().tilesSlow[IMAGERY]).toEqual(expect.any(String));
    adapter.simulateTileLayerFailure(IMAGERY);
    expect(state().tilesUnavailable[IMAGERY]).toEqual(expect.any(String));
    adapter.simulateTileLayerRecovery(IMAGERY);
    expect(state().tilesUnavailable[IMAGERY]).toBeUndefined();
  });

  describe("a tap on a drawn feature", () => {
    const POINTS = SAMPLE_FEED_LAYER.id;

    async function drawnPoint(given: Partial<MapDataLayersOptions> = {}) {
      const page = setup([SAMPLE_FEED_LAYER]);
      const binding = page.bind({ ...page.options, ...given });
      page.source.setFeatures(POINTS, [samplePoint("a")]);
      page.session.setEnabled(POINTS, true);
      await vi.waitFor(() => expect(drawnIds(page.adapter)).toEqual([POINTS]));
      return { ...page, binding };
    }

    it("opens the feature's card through the session, and tells the app", async () => {
      const onFeatureClick = vi.fn();
      const { adapter, session } = await drawnPoint({ onFeatureClick });
      adapter.simulateFeatureClick(POINTS, "a");
      expect(session.getSnapshot().state.selection).toMatchObject({
        layerId: POINTS,
        featureId: "a",
      });
      expect(onFeatureClick).toHaveBeenCalledTimes(1);
    });

    it("does nothing while taps mean something else, and again once they do not", async () => {
      const onFeatureClick = vi.fn();
      const { adapter, session, binding, options } = await drawnPoint({
        ignoreTaps: true,
      });
      adapter.simulateFeatureClick(POINTS, "a");
      expect(session.getSnapshot().state.selection).toBeNull();
      binding.update({ ...options, ignoreTaps: false, onFeatureClick });
      adapter.simulateFeatureClick(POINTS, "a");
      expect(session.getSnapshot().state.selection).not.toBeNull();
      expect(onFeatureClick).toHaveBeenCalledTimes(1);
    });
  });

  describe("a lookup in flight when taps start to mean something else", () => {
    const TAP = { position: { lat: -33.9, lng: 18.4 }, zoom: 10 };

    function holdALookup() {
      const page = setup([SAMPLE_IDENTIFY_LAYER]);
      page.source.setIdentified(SAMPLE_IDENTIFY_LAYER.id, [samplePoint("a")]);
      const release = page.source.holdIdentify(SAMPLE_IDENTIFY_LAYER.id);
      page.session.setEnabled(SAMPLE_IDENTIFY_LAYER.id, true);
      const pending = page.session.identifyAt(TAP);
      return { ...page, pending, release };
    }

    it("is canceled by a binding that starts while they do", async () => {
      const { session, options, bind, pending, release } = holdALookup();
      bind({ ...options, ignoreTaps: true });
      expect(session.getSnapshot().state.identifying).toBe(false);
      release();
      expect(await pending).toBeNull();
    });

    it("is canceled when they start to, and not by an update that leaves them as they were", async () => {
      const { session, options, bind, pending, release } = holdALookup();
      const binding = bind();
      binding.update({ ...options, onFeatureClick: vi.fn() });
      expect(session.getSnapshot().state.identifying).toBe(true);
      binding.update({ ...options, ignoreTaps: true });
      expect(session.getSnapshot().state.identifying).toBe(false);
      release();
      expect(await pending).toBeNull();
    });
  });

  describe("the language", () => {
    const areas: FeedLayerDefinition<ShapeStyle> = {
      ...SAMPLE_AREA_LAYER,
      style: {
        ...SAMPLE_AREA_LAYER.style,
        label: { template: "{density|number}", minZoom: 3 },
      },
    };
    const labelOf = (adapter: FakeMapAdapter) =>
      adapter.styledShapesOf(AREAS)?.shapes[0]?.label;

    it("draws a figure's label again, in the new language, when the messages change", async () => {
      const { adapter, session, source, options, bind } = setup([areas]);
      source.setFeatures(AREAS, [sampleArea("p", { density: 1234567 })]);
      const binding = bind();
      session.setEnabled(AREAS, true);
      await vi.waitFor(() => expect(labelOf(adapter)).toBe("1,234,567"));
      binding.update({
        ...options,
        messages: new FakeMessageCatalog({ language: "de" }),
      });
      expect(labelOf(adapter)).toBe("1.234.567");
    });

    it("draws nothing again when the options change but the messages and formatters do not", async () => {
      const { adapter, session, source, options, bind } = setup([areas]);
      source.setFeatures(AREAS, [sampleArea("p", { density: 1234567 })]);
      const binding = bind();
      session.setEnabled(AREAS, true);
      await vi.waitFor(() => expect(labelOf(adapter)).toBe("1,234,567"));
      const draw = vi.spyOn(adapter, "setStyledShapes");
      binding.update({ ...options, onFeatureClick: vi.fn() });
      expect(draw).not.toHaveBeenCalled();
    });
  });

  describe("stopping", () => {
    it("takes everything it drew away", () => {
      const { adapter, session, bind } = setup();
      const binding = bind();
      session.setEnabled(IMAGERY, true);
      binding.stop();
      expect(drawnIds(adapter)).toEqual([]);
    });

    it("leaves no timer and no listener behind, and a call after it does nothing", () => {
      vi.useFakeTimers();
      const { adapter, session, options, bind } = setup([
        SAMPLE_QUERY_LAYER,
        SAMPLE_TILE_LAYER,
      ]);
      const binding = bind();
      session.setEnabled(QUERY, true);
      adapter.setView({ center: { lat: 10, lng: 20 } });
      expect(vi.getTimerCount()).toBe(1);
      binding.stop();
      expect(vi.getTimerCount()).toBe(0);
      const view = session.getSnapshot().state.view;
      adapter.setView({ center: { lat: 11, lng: 21 } });
      expect(vi.getTimerCount()).toBe(0);
      session.setEnabled(IMAGERY, true);
      adapter.simulateTileLayerFailure(IMAGERY);
      expect(drawnIds(adapter)).toEqual([]);
      expect(session.getSnapshot().state.tilesUnavailable).toEqual({});
      binding.update({ ...options, ignoreTaps: true });
      binding.stop();
      expect(session.getSnapshot().state.view).toBe(view);
      expect(drawnIds(adapter)).toEqual([]);
    });

    it("can be followed by another binding, as when the tree mounts again", () => {
      const { adapter, session, bind } = setup();
      session.setEnabled(IMAGERY, true);
      bind().stop();
      expect(drawnIds(adapter)).toEqual([]);
      const again = bind();
      expect(drawnIds(adapter)).toEqual([IMAGERY]);
      session.setEnabled(IMAGERY, false);
      expect(drawnIds(adapter)).toEqual([]);
      again.stop();
    });
  });
});
