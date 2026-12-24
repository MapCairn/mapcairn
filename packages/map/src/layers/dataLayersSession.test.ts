// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type Bounds,
  createFakeServices,
  FakeLayerCatalog,
  type IdentifyTarget,
  type LayerDefinition,
  type LayersUrlState,
  SAMPLE_ALERT_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  SAMPLE_QUERY_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_VECTOR_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AnnounceOptions } from "../ui/LiveRegion";
import { englishAnnounce } from "../ui/LiveRegion/englishAnnounce";
import { NOW, settled } from "./dataLayersHarness";
import { createDataLayersSession } from "./dataLayersSession";
import { tilesOf } from "./dataLayersState";

const FEED = SAMPLE_FEED_LAYER.id;
const ALERTS = SAMPLE_ALERT_LAYER.id;
const QUERY = SAMPLE_QUERY_LAYER.id;
const IMAGERY = SAMPLE_TILE_LAYER.id;
const VECTOR = SAMPLE_VECTOR_LAYER.id;
const RAIN: LayerDefinition = {
  ...SAMPLE_IDENTIFY_LAYER,
  id: "rain",
  name: "Rainfall",
};
const AREA: Bounds = { west: 2.2, south: 48.8, east: 2.5, north: 48.95 };
const WIDER_AREA: Bounds = { west: 2.0, south: 48.65, east: 2.6, north: 49.1 };
const TAP: IdentifyTarget = { position: { lat: -33.9, lng: 18.4 }, zoom: 10 };
const IMAGERY_TILES = "https://tiles.test/2026-11-08/{z}/{y}/{x}.jpg";

interface Said {
  readonly text: string;
  readonly options: AnnounceOptions | undefined;
}

function setup(
  definitions: readonly LayerDefinition[] = [SAMPLE_FEED_LAYER],
  initial?: LayersUrlState,
) {
  const catalog = new FakeLayerCatalog(definitions);
  const services = createFakeServices({ layers: catalog });
  const source = services.fakes.layerSource;
  const spoken: Said[] = [];
  const announce = englishAnnounce((text, options) => {
    spoken.push({ text, options });
  });
  const knobs = { offline: false };
  const session = createDataLayersSession({
    catalog,
    layerSource: source,
    initial,
    now: () => NOW,
    announce: () => announce,
    isOffline: () => knobs.offline,
  });
  const stop = session.connect();
  return {
    catalog,
    session,
    source,
    knobs,
    stop,
    said: () => [...spoken],
    state: () => session.getSnapshot().state,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("createDataLayersSession", () => {
  it("starts with every layer off and asks for nothing", async () => {
    const { source, state } = setup([SAMPLE_FEED_LAYER, SAMPLE_TILE_LAYER]);
    await settled();
    expect(state().enabled).toEqual([]);
    expect(source.requests).toHaveLength(0);
  });

  it("keeps the same snapshot until something it holds changes, and tells its subscribers when it does", () => {
    const { session } = setup();
    const listener = vi.fn();
    const stop = session.subscribe(listener);
    const first = session.getSnapshot();
    expect(session.getSnapshot()).toBe(first);
    session.setEnabled(FEED, true);
    expect(session.getSnapshot()).not.toBe(first);
    expect(listener).toHaveBeenCalled();
    stop();
  });

  it("asks for nothing until it is connected, then for what the layers that are on want", async () => {
    const catalog = new FakeLayerCatalog([SAMPLE_FEED_LAYER]);
    const services = createFakeServices({ layers: catalog });
    const source = services.fakes.layerSource;
    source.setFeatures(FEED, [samplePoint("a")]);
    const session = createDataLayersSession({
      catalog,
      layerSource: source,
      initial: { enabled: [FEED], controls: {} },
      now: () => NOW,
      announce: () => englishAnnounce(() => {}),
      isOffline: () => false,
    });
    await settled();
    expect(source.requests).toHaveLength(0);
    const stop = session.connect();
    expect(source.requests).toHaveLength(1);
    stop();
  });

  describe("loading", () => {
    it("loads a feed layer when it is turned on, shows what it found and says so once", async () => {
      const { session, source, said, state } = setup();
      source.setFeatures(FEED, [samplePoint("a"), samplePoint("b")]);
      session.setEnabled(FEED, true);
      expect(state().results[FEED]?.status).toEqual({ kind: "loading" });
      await settled();
      expect(state().results[FEED]?.status).toMatchObject({
        kind: "ready",
        count: 2,
      });
      expect(said()).toHaveLength(1);
      expect(said()[0]?.options).toEqual({ priority: "polite" });
    });

    it("loads a layer again that a listener turns back on as it goes off", async () => {
      const { session, source, state } = setup();
      source.setFeatures(FEED, [samplePoint("a")]);
      session.setEnabled(FEED, true);
      await settled();
      session.subscribe(() => {
        if (!state().enabled.includes(FEED)) {
          session.setEnabled(FEED, true);
        }
      });
      session.setEnabled(FEED, false);
      await settled();
      expect(state().results[FEED]?.status.kind).toBe("ready");
      expect(source.requests).toHaveLength(2);
    });

    it("cancels the request of a layer that is turned off", () => {
      const { session, source } = setup();
      source.hold();
      session.setEnabled(FEED, true);
      session.setEnabled(FEED, false);
      expect(source.requests[0]?.signal?.aborted).toBe(true);
    });

    it("loads a layer that a listener turns back on while it was still loading", async () => {
      const { session, source, state } = setup();
      source.setFeatures(FEED, [samplePoint("a")]);
      const release = source.hold();
      session.setEnabled(FEED, true);
      session.subscribe(() => {
        if (!state().enabled.includes(FEED)) {
          session.setEnabled(FEED, true);
        }
      });
      session.setEnabled(FEED, false);
      release();
      await settled();
      expect(state().results[FEED]?.status.kind).toBe("ready");
    });

    it("makes one request for a turn-on that also says it is on", async () => {
      const { session, source } = setup([SAMPLE_FEED_LAYER, SAMPLE_TILE_LAYER]);
      source.setFeatures(FEED, [samplePoint("a")]);
      session.setEnabled(FEED, true);
      session.setEnabled(IMAGERY, true);
      await settled();
      expect(source.requests).toHaveLength(1);
    });

    it("loads again on a control change, canceling the request for the earlier address", async () => {
      const { session, source } = setup();
      source.setFeatures(FEED, [samplePoint("a")]);
      const release = source.hold();
      session.setEnabled(FEED, true);
      session.setControl(FEED, "window", "hour");
      release();
      await settled();
      expect(source.requests.map((request) => request.signal?.aborted)).toEqual(
        [true, false],
      );
    });

    it("words a failure as offline when the device was offline as the load failed", async () => {
      const { session, source, knobs, state } = setup();
      source.fail(FEED, "network");
      const release = source.hold();
      session.setEnabled(FEED, true);
      knobs.offline = true;
      release();
      await settled();
      expect(state().results[FEED]?.status).toMatchObject({
        kind: "error",
        offline: true,
      });
    });

    it("words a failure as not offline when the device was online", async () => {
      const { session, source, state } = setup();
      source.fail(FEED, "network");
      session.setEnabled(FEED, true);
      await settled();
      expect(state().results[FEED]?.status).toEqual({
        kind: "error",
        error: "network",
      });
    });

    it("loads again on retry", async () => {
      const { session, source } = setup();
      source.fail(FEED, "network");
      session.setEnabled(FEED, true);
      await settled();
      source.setFeatures(FEED, [samplePoint("a")]);
      session.retry(FEED);
      await settled();
      expect(source.requests).toHaveLength(2);
      expect(session.getSnapshot().state.results[FEED]?.status).toMatchObject({
        kind: "ready",
      });
    });

    describe("refresh", () => {
      it("loads a feed layer that is on again, asking for fresh data, and only that layer", async () => {
        const { session, source } = setup([
          SAMPLE_FEED_LAYER,
          SAMPLE_ALERT_LAYER,
        ]);
        source.setFeatures(FEED, [samplePoint("a")]);
        source.setFeatures(ALERTS, [samplePoint("b")]);
        session.setEnabled(FEED, true);
        session.setEnabled(ALERTS, true);
        await settled();
        expect(source.requests).toHaveLength(2);
        source.setFeatures(FEED, [samplePoint("a"), samplePoint("c")]);
        session.refresh(FEED);
        await settled();
        expect(source.requests).toHaveLength(3);
        expect(source.requests[2]).toMatchObject({
          definition: { id: FEED },
          fresh: true,
        });
        expect(source.requests[0]).not.toHaveProperty("fresh");
        expect(
          session.getSnapshot().state.results[FEED]?.features,
        ).toHaveLength(2);
      });

      it("keeps the features on show while the new answer is awaited", async () => {
        const { session, source } = setup();
        source.setFeatures(FEED, [samplePoint("a")]);
        session.setEnabled(FEED, true);
        await settled();
        const release = source.hold();
        session.refresh(FEED);
        expect(session.getSnapshot().state.results[FEED]).toMatchObject({
          status: { kind: "loading" },
          features: [{ id: "a" }],
        });
        release();
        await settled();
      });

      it("shows the failure as for any load, and a later load is not fresh", async () => {
        const { session, source } = setup();
        source.setFeatures(FEED, [samplePoint("a")]);
        session.setEnabled(FEED, true);
        await settled();
        source.fail(FEED, "network");
        session.refresh(FEED);
        await settled();
        expect(session.getSnapshot().state.results[FEED]?.status).toEqual({
          kind: "error",
          error: "network",
        });
        source.setFeatures(FEED, [samplePoint("a")]);
        session.retry(FEED);
        await settled();
        expect(source.requests.at(-1)).not.toHaveProperty("fresh");
      });

      it("cancels a load still in flight and asks again", async () => {
        const { session, source } = setup();
        source.setFeatures(FEED, [samplePoint("a")]);
        const release = source.hold();
        session.setEnabled(FEED, true);
        session.refresh(FEED);
        release();
        await settled();
        expect(source.requests).toHaveLength(2);
        expect(session.getSnapshot().state.results[FEED]?.status).toMatchObject(
          {
            kind: "ready",
          },
        );
      });

      it("makes the next load of a layer that is off fresh, once, and asks nothing now", async () => {
        const { session, source } = setup();
        source.setFeatures(FEED, [samplePoint("a")]);
        session.refresh(FEED);
        await settled();
        expect(source.requests).toHaveLength(0);
        session.setEnabled(FEED, true);
        await settled();
        expect(source.requests[0]).toMatchObject({ fresh: true });
        session.setControl(FEED, "window", "hour");
        await settled();
        expect(source.requests).toHaveLength(2);
        expect(source.requests[1]).not.toHaveProperty("fresh");
      });

      it("asks a query layer again for the window it showed", async () => {
        const { session, source } = setup([SAMPLE_QUERY_LAYER]);
        source.setFeatures(QUERY, [samplePoint("a")]);
        session.setEnabled(QUERY, true);
        session.setView(AREA, 12);
        await settled();
        session.refresh(QUERY);
        await settled();
        expect(source.requests).toHaveLength(2);
        expect(source.requests[1]).toMatchObject({ fresh: true });
        expect(source.requests[1]?.area).toEqual(source.requests[0]?.area);
      });

      it("ignores an id the catalog does not hold, and changes nothing", async () => {
        const { session, source } = setup();
        const before = session.getSnapshot();
        session.refresh("no-such-layer");
        await settled();
        expect(source.requests).toHaveLength(0);
        expect(session.getSnapshot()).toBe(before);
      });

      it("counts a refresh of a tile layer, for the map binding to draw it again", async () => {
        const { session } = setup([SAMPLE_TILE_LAYER, SAMPLE_VECTOR_LAYER]);
        session.setEnabled(IMAGERY, true);
        session.setEnabled(VECTOR, true);
        session.refresh(IMAGERY);
        session.refresh(IMAGERY);
        session.refresh(VECTOR);
        expect(session.getSnapshot().state.refreshes).toEqual({
          [IMAGERY]: 2,
          [VECTOR]: 1,
        });
      });
    });

    it("asks a query layer for a window once a view is set, and not again for a view inside it", async () => {
      const { session, source } = setup([SAMPLE_QUERY_LAYER]);
      source.setFeatures(QUERY, [samplePoint("a")]);
      session.setEnabled(QUERY, true);
      session.setView(AREA, 12);
      await settled();
      expect(source.requests).toHaveLength(1);
      session.setView(AREA, 12);
      await settled();
      expect(source.requests).toHaveLength(1);
      session.setView(WIDER_AREA, 12);
      await settled();
      expect(source.requests).toHaveLength(2);
    });

    it("says a layer outside its zoom window which way to zoom, once", async () => {
      const { session, said } = setup([SAMPLE_VECTOR_LAYER]);
      session.setEnabled(VECTOR, true);
      const afterOn = said().length;
      session.setView(AREA, 1);
      session.setView(WIDER_AREA, 1);
      expect(said()).toHaveLength(afterOn + 1);
      expect(said().at(-1)?.options).toEqual({ priority: "polite" });
    });

    it("cancels the requests in flight when it stops, and starts afresh when connected again", async () => {
      const { session, source, stop, state } = setup();
      source.setFeatures(FEED, [samplePoint("a")]);
      const release = source.hold();
      session.setEnabled(FEED, true);
      stop();
      release();
      await settled();
      expect(source.requests[0]?.signal?.aborted).toBe(true);
      expect(state().results[FEED]?.status).toEqual({ kind: "loading" });
      const stopAgain = session.connect();
      await settled();
      expect(source.requests).toHaveLength(2);
      expect(state().results[FEED]?.status).toMatchObject({ kind: "ready" });
      stopAgain();
    });
  });

  describe("the order of the layers that are on", () => {
    it("puts a layer that is turned on at the top of its kind, so the layers already on look as they did", () => {
      const { session, state } = setup([
        SAMPLE_FEED_LAYER,
        SAMPLE_ALERT_LAYER,
        SAMPLE_TILE_LAYER,
      ]);
      session.setEnabled(FEED, true);
      session.setEnabled(IMAGERY, true);
      session.setEnabled(ALERTS, true);
      expect(state().enabled).toEqual([IMAGERY, FEED, ALERTS]);
    });

    it("keeps the order a link names, whatever the kinds", async () => {
      const { state } = setup([SAMPLE_FEED_LAYER, SAMPLE_TILE_LAYER], {
        enabled: [FEED, IMAGERY],
        controls: {},
      });
      await settled();
      expect(state().enabled).toEqual([FEED, IMAGERY]);
    });

    it("puts a layer turned on after a link's own order above the link's layers of its kind", async () => {
      const { session, state } = setup(
        [SAMPLE_FEED_LAYER, SAMPLE_ALERT_LAYER, SAMPLE_TILE_LAYER],
        { enabled: [FEED, IMAGERY], controls: {} },
      );
      await settled();
      session.setEnabled(ALERTS, true);
      expect(state().enabled).toEqual([FEED, IMAGERY, ALERTS]);
    });

    it("restores the order Undo found after Turn off all", async () => {
      const { session, state } = setup([SAMPLE_FEED_LAYER, SAMPLE_TILE_LAYER], {
        enabled: [FEED, IMAGERY],
        controls: {},
      });
      await settled();
      session.turnOff([IMAGERY, FEED]);
      session.undoTurnOff();
      expect(state().enabled).toEqual([FEED, IMAGERY]);
    });
  });

  describe("moving a layer", () => {
    function threeOn() {
      const made = setup(
        [SAMPLE_FEED_LAYER, SAMPLE_ALERT_LAYER, SAMPLE_TILE_LAYER],
        { enabled: [IMAGERY, FEED, ALERTS], controls: {} },
      );
      return made;
    }

    it("moves a layer toward the top of the map, which is later in the stack, and says where it went counted from the top", async () => {
      const { session, said, state } = threeOn();
      await settled();
      session.moveLayer(IMAGERY, "up");
      expect(state().enabled).toEqual([FEED, IMAGERY, ALERTS]);
      expect(said().at(-1)).toEqual({
        text: "Sample imagery moved to 2 of 3.",
        options: { priority: "polite", keep: true },
      });
    });

    it("moves a layer toward the bottom and says where it went", async () => {
      const { session, said, state } = threeOn();
      await settled();
      session.moveLayer(ALERTS, "down");
      expect(state().enabled).toEqual([IMAGERY, ALERTS, FEED]);
      expect(said().at(-1)?.text).toMatch(/moved to 2 of 3\.$/);
    });

    it("does nothing and says nothing at either end, for a layer that is off or for one it does not know", async () => {
      const { session, said, state } = threeOn();
      await settled();
      const before = state();
      const spoken = said().length;
      session.moveLayer(ALERTS, "up");
      session.moveLayer(IMAGERY, "down");
      session.moveLayer("not-a-layer", "up");
      expect(state()).toBe(before);
      expect(said()).toHaveLength(spoken);
    });

    it("lets the Undo offer go, as a switch by hand does, so Undo cannot put the order back", async () => {
      const { session, state } = threeOn();
      await settled();
      session.turnOff([ALERTS]);
      expect(state().undo).not.toBeNull();
      session.moveLayer(IMAGERY, "up");
      expect(state().undo).toBeNull();
    });
  });

  describe("the Undo offer", () => {
    function withTwoOn() {
      vi.useFakeTimers();
      const made = setup([SAMPLE_FEED_LAYER, SAMPLE_TILE_LAYER]);
      made.session.setEnabled(FEED, true);
      made.session.setEnabled(IMAGERY, true);
      made.session.turnOff([FEED, IMAGERY]);
      return made;
    }

    it("turns layers off as one change, says so once and offers Undo", () => {
      const { session, said, state } = withTwoOn();
      expect(state().enabled).toEqual([]);
      expect(state().undo).toMatchObject({ ids: [FEED, IMAGERY] });
      expect(said().at(-1)?.options).toEqual({
        priority: "polite",
        keep: true,
      });
      expect(session.getSnapshot().state.undo).not.toBeNull();
    });

    it("keeps the offer however long it is left, as no touch, pointer or key holds a countdown", () => {
      const { state } = withTwoOn();
      vi.advanceTimersByTime(24 * 60 * 60 * 1000);
      expect(state().undo).not.toBeNull();
    });

    it("still turns the layers back on after a long wait", () => {
      const { session, state } = withTwoOn();
      vi.advanceTimersByTime(24 * 60 * 60 * 1000);
      session.undoTurnOff();
      expect(state().enabled).toEqual([IMAGERY, FEED]);
      expect(state().undo).toBeNull();
    });

    it("lets the offer go when a person switches a layer by hand, the next action on the sheet", () => {
      const { session, state } = withTwoOn();
      session.setEnabled(FEED, true);
      expect(state().undo).toBeNull();
    });

    it("keeps the offer when a switch changes nothing", () => {
      const { session, state } = withTwoOn();
      session.setEnabled(FEED, false);
      session.setEnabled("not-a-layer", true);
      expect(state().undo).not.toBeNull();
    });

    it("turns the layers back on in one change and says so", () => {
      const { session, said, state } = withTwoOn();
      session.undoTurnOff();
      expect(state().enabled).toEqual([IMAGERY, FEED]);
      expect(state().undo).toBeNull();
      expect(said().at(-1)?.options).toEqual({
        priority: "polite",
        keep: true,
      });
    });
  });

  describe("the catalog", () => {
    it("turns off a layer that goes, aborts its request and says so once", async () => {
      const { catalog, source, said, state } = setup(
        [SAMPLE_FEED_LAYER, SAMPLE_ALERT_LAYER],
        { enabled: [FEED], controls: {} },
      );
      source.hold();
      const before = said().length;
      const signal = source.requests[0]?.signal;
      expect(signal?.aborted).toBe(false);
      catalog.setLayers([SAMPLE_ALERT_LAYER]);
      expect(signal?.aborted).toBe(true);
      expect(state().enabled).toEqual([]);
      expect(said()).toHaveLength(before + 1);
      catalog.setLayers([SAMPLE_ALERT_LAYER]);
      expect(said()).toHaveLength(before + 1);
    });

    it("takes the layers in when a catalog that was loading becomes ready, and waits for them meanwhile", () => {
      const catalog = new FakeLayerCatalog();
      catalog.setState({ status: "loading" });
      const services = createFakeServices({ layers: catalog });
      const session = createDataLayersSession({
        catalog,
        layerSource: services.fakes.layerSource,
        initial: { enabled: [FEED], controls: {} },
        now: () => NOW,
        announce: () => englishAnnounce(() => {}),
        isOffline: () => false,
      });
      const stop = session.connect();
      expect(session.getSnapshot().definitions).toEqual([]);
      expect(session.getSnapshot().state.enabled).toEqual([]);
      catalog.setLayers([SAMPLE_FEED_LAYER]);
      expect(session.getSnapshot().definitions).toEqual([SAMPLE_FEED_LAYER]);
      expect(session.getSnapshot().state.enabled).toEqual([FEED]);
      stop();
    });

    it("takes a list that arrived between the first read and connecting", () => {
      const catalog = new FakeLayerCatalog([]);
      const services = createFakeServices({ layers: catalog });
      const session = createDataLayersSession({
        catalog,
        layerSource: services.fakes.layerSource,
        now: () => NOW,
        announce: () => englishAnnounce(() => {}),
        isOffline: () => false,
      });
      catalog.setLayers([SAMPLE_FEED_LAYER]);
      const stop = session.connect();
      expect(session.getSnapshot().definitions).toEqual([SAMPLE_FEED_LAYER]);
      stop();
    });

    it("stops following the catalog once it stops", () => {
      const { catalog, session, stop } = setup([SAMPLE_FEED_LAYER]);
      stop();
      catalog.setLayers([]);
      expect(session.getSnapshot().definitions).toEqual([SAMPLE_FEED_LAYER]);
    });

    it("asks the catalog to load again only when its load failed", () => {
      const { catalog, session } = setup();
      session.retryCatalog();
      expect(catalog.refreshes).toBe(0);
      catalog.setState({ status: "failed", reason: "network" });
      session.retryCatalog();
      expect(catalog.refreshes).toBe(1);
    });
  });

  describe("tile reports", () => {
    it("records tiles that are slow once, and clears them when a tile loads", () => {
      const { session, said, state } = setup([SAMPLE_TILE_LAYER]);
      session.setEnabled(IMAGERY, true);
      const before = said().length;
      session.reportTilesSlow(IMAGERY, IMAGERY_TILES);
      session.reportTilesSlow(IMAGERY, IMAGERY_TILES);
      expect(state().tilesSlow[IMAGERY]).toBe(IMAGERY_TILES);
      expect(said()).toHaveLength(before + 1);
      session.reportTilesRecovered(IMAGERY, IMAGERY_TILES);
      expect(state().tilesSlow[IMAGERY]).toBeUndefined();
      expect(said()).toHaveLength(before + 2);
    });

    it("checks a report against the layer's tiles now, and against whether it is on", () => {
      const { session, state } = setup([SAMPLE_TILE_LAYER]);
      session.reportTilesUnavailable(IMAGERY, IMAGERY_TILES);
      session.setEnabled(IMAGERY, true);
      session.reportTilesUnavailable(IMAGERY, "https://tiles.test/other");
      expect(state().tilesUnavailable).toEqual({});
      session.reportTilesUnavailable(IMAGERY, IMAGERY_TILES);
      expect(state().tilesUnavailable[IMAGERY]).toBe(IMAGERY_TILES);
    });

    it("records slow, unavailable and recovered for a vector tile layer, and says each once", () => {
      const { session, said, state } = setup([SAMPLE_VECTOR_LAYER]);
      session.setEnabled(VECTOR, true);
      const tiles = tilesOf(SAMPLE_VECTOR_LAYER, {}, 0) as string;
      const before = said().length;
      session.reportTilesSlow(VECTOR, tiles);
      expect(state().tilesSlow[VECTOR]).toBe(tiles);
      session.reportTilesUnavailable(VECTOR, tiles);
      session.reportTilesUnavailable(VECTOR, tiles);
      expect(state().tilesUnavailable[VECTOR]).toBe(tiles);
      expect(state().tilesSlow[VECTOR]).toBeUndefined();
      session.reportTilesRecovered(VECTOR, tiles);
      expect(state().tilesUnavailable[VECTOR]).toBeUndefined();
      expect(said()).toHaveLength(before + 3);
    });

    it("replaces slow with unavailable for the same tiles", () => {
      const { session, state } = setup([SAMPLE_TILE_LAYER]);
      session.setEnabled(IMAGERY, true);
      session.reportTilesSlow(IMAGERY, IMAGERY_TILES);
      session.reportTilesUnavailable(IMAGERY, IMAGERY_TILES);
      expect(state().tilesSlow[IMAGERY]).toBeUndefined();
      expect(state().tilesUnavailable[IMAGERY]).toBe(IMAGERY_TILES);
    });
  });

  describe("cards, lists and the affected area", () => {
    it("opens a card, and closes it with null", async () => {
      const { session, source, state } = setup();
      source.setFeatures(FEED, [samplePoint("a")]);
      session.setEnabled(FEED, true);
      await settled();
      session.select(FEED, "a", { focus: true });
      expect(state().selection).toMatchObject({
        layerId: FEED,
        featureId: "a",
      });
      expect(state().focusRequest).toBe(1);
      session.consumeFocus();
      expect(state().focusHandled).toBe(1);
      session.select(FEED, null);
      expect(state().selection).toBeNull();
    });

    it("opens the list of features found together, says how many, and goes back to it", async () => {
      const { session, source, said, state } = setup();
      source.setFeatures(FEED, [samplePoint("a"), samplePoint("b")]);
      session.setEnabled(FEED, true);
      await settled();
      const before = said().length;
      session.choose([
        { layerId: FEED, featureId: "a" },
        { layerId: FEED, featureId: "b" },
        { layerId: FEED, featureId: "a" },
        { layerId: FEED, featureId: "missing" },
      ]);
      expect(state().choices).toHaveLength(2);
      expect(said()).toHaveLength(before + 1);
      session.select(FEED, "a", { keepChoices: true });
      session.backToChoices({ focus: true });
      expect(state().selection).toBeNull();
      expect(state().choices).toHaveLength(2);
      expect(state().focusRequest).toBe(1);
    });

    it("asks for the affected area of a feature, closes it and cancels its request", async () => {
      const { session, source, state } = setup([SAMPLE_ALERT_LAYER]);
      source.setFeatures(ALERTS, [
        samplePoint("a", { area: "https://alerts.test/shape/a" }),
      ]);
      source.setDetail(ALERTS, [samplePoint("shape")]);
      session.setEnabled(ALERTS, true);
      await settled();
      const release = source.hold();
      session.showDetail(ALERTS, "a");
      expect(state().detail?.status).toBe("loading");
      session.hideDetail();
      expect(source.detailRequests[0]?.signal?.aborted).toBe(true);
      release();
      await settled();
      expect(state().detail).toBeNull();
    });

    it("cancels the affected area's request when it stops", async () => {
      const { session, source, stop } = setup([SAMPLE_ALERT_LAYER]);
      source.setFeatures(ALERTS, [
        samplePoint("a", { area: "https://alerts.test/shape/a" }),
      ]);
      source.setDetail(ALERTS, [samplePoint("shape")]);
      session.setEnabled(ALERTS, true);
      await settled();
      source.hold();
      session.showDetail(ALERTS, "a");
      stop();
      expect(source.detailRequests[0]?.signal?.aborted).toBe(true);
    });

    it("cancels the affected area's request when its layer is turned off", async () => {
      const { session, source } = setup([SAMPLE_ALERT_LAYER]);
      source.setFeatures(ALERTS, [
        samplePoint("a", { area: "https://alerts.test/shape/a" }),
      ]);
      source.setDetail(ALERTS, [samplePoint("shape")]);
      session.setEnabled(ALERTS, true);
      await settled();
      source.hold();
      session.showDetail(ALERTS, "a");
      session.setEnabled(ALERTS, false);
      expect(source.detailRequests[0]?.signal?.aborted).toBe(true);
    });
  });

  describe("a tap", () => {
    it("cancels the lookup of a layer that is turned off meanwhile", async () => {
      const { session, source, state } = setup([RAIN], {
        enabled: ["rain"],
        controls: {},
      });
      source.setIdentified("rain", [samplePoint("a")]);
      const release = source.holdIdentify("rain");
      const lookup = session.identifyAt(TAP);
      expect(state().identifying).toBe(true);
      session.setEnabled("rain", false);
      expect(source.identifyRequests[0]?.signal?.aborted).toBe(true);
      release();
      expect(await lookup).toBeNull();
      expect(state().selection).toBeNull();
    });

    it("says one message for what its answers changed, and no effect adds another", async () => {
      const wind: LayerDefinition = { ...RAIN, id: "wind", name: "Wind" };
      const { session, source, said } = setup([RAIN, wind], {
        enabled: ["rain", "wind"],
        controls: {},
      });
      source.setIdentified("rain", [samplePoint("a")]);
      source.setIdentified("wind", [samplePoint("b")]);
      await session.identifyAt(TAP);
      expect(said()).toHaveLength(1);
    });

    it("is canceled when the session stops", async () => {
      const { session, source, stop } = setup([RAIN], {
        enabled: ["rain"],
        controls: {},
      });
      source.setIdentified("rain", [samplePoint("a")]);
      const release = source.holdIdentify("rain");
      const lookup = session.identifyAt(TAP);
      stop();
      expect(source.identifyRequests[0]?.signal?.aborted).toBe(true);
      release();
      expect(await lookup).toBeNull();
    });

    it("opens the card of what it finds", async () => {
      const { session, source, state } = setup([RAIN], {
        enabled: ["rain"],
        controls: {},
      });
      source.setIdentified("rain", [samplePoint("a")]);
      expect(await session.identifyAt(TAP)).toEqual({ asked: 1, found: 1 });
      expect(state().selection).toMatchObject({ layerId: "rain" });
    });

    it("is canceled by opening a card, and says whether there was one to cancel", async () => {
      const { session, source, state } = setup([RAIN, SAMPLE_FEED_LAYER], {
        enabled: ["rain", FEED],
        controls: {},
      });
      source.setFeatures(FEED, [samplePoint("a")]);
      await settled();
      source.setIdentified("rain", [samplePoint("z")]);
      const release = source.holdIdentify("rain");
      const lookup = session.identifyAt(TAP);
      session.select(FEED, "a");
      release();
      expect(await lookup).toBeNull();
      expect(state().selection).toMatchObject({ layerId: FEED });
      expect(session.cancelIdentify()).toBe(false);
    });
  });

  it("says a layer is on before it says the layer is outside its zoom window", () => {
    const { session, said } = setup([SAMPLE_VECTOR_LAYER]);
    session.setView(AREA, 1);
    session.setEnabled(VECTOR, true);
    expect(said().map(({ options }) => options)).toEqual([
      { priority: "polite", keep: true },
      { priority: "polite" },
    ]);
  });
});
