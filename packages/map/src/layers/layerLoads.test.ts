// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type Bounds,
  type LayerDefinition,
  SAMPLE_FEED_LAYER,
  SAMPLE_QUERY_LAYER,
  SAMPLE_VECTOR_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import type { Announce } from "../ui/LiveRegion";
import {
  createDataLayersHarness,
  type DataLayersHarness,
  NOW,
  settled,
} from "./dataLayersHarness";
import { createLayerLoads, type LayerLoads } from "./layerLoads";
import { viewZoomLimit, wantedLoads } from "./loadRequests";

const FEED = SAMPLE_FEED_LAYER.id;
const QUERY = SAMPLE_QUERY_LAYER.id;
const AREA: Bounds = { west: 2.2, south: 48.8, east: 2.5, north: 48.95 };

interface Setup {
  readonly harness: DataLayersHarness;
  readonly loads: LayerLoads;
  readonly source: DataLayersHarness["services"]["fakes"]["layerSource"];
  /** What the enabled layers want now, as the hook and the session work it out. */
  readonly wanted: () => ReturnType<typeof wantedLoads>;
  /** Where the loads announce and whether they are offline, which a test may change between calls. */
  readonly knobs: { announce: Announce; offline: boolean };
}

function setup(
  definitions: readonly LayerDefinition[] = [SAMPLE_FEED_LAYER],
): Setup {
  const harness = createDataLayersHarness(definitions);
  const knobs = { announce: harness.announce, offline: false };
  const source = harness.services.fakes.layerSource;
  const loads = createLayerLoads({
    layerSource: source,
    update: harness.update,
    now: () => NOW,
    isOffline: () => knobs.offline,
    announce: () => knobs.announce,
  });
  const byId = new Map(
    definitions.map((definition) => [definition.id, definition]),
  );
  return {
    harness,
    loads,
    source,
    knobs,
    wanted() {
      const { enabled, controls, retries, refreshes, view } =
        harness.getState();
      return wantedLoads({
        enabled,
        definitions: byId,
        controls,
        retries,
        refreshes,
        view,
        windows: loads.windows,
        now: NOW,
      });
    },
  };
}

const statusOf = (harness: DataLayersHarness, id: string) =>
  harness.getState().results[id]?.status;

describe("createLayerLoads", () => {
  it("shows a layer loading, then ready, and says what it found once, politely", async () => {
    const { harness, loads, source, wanted } = setup();
    source.setFeatures(FEED, [samplePoint("a"), samplePoint("b")]);
    harness.enable(FEED);
    loads.sync(wanted());
    expect(statusOf(harness, FEED)).toEqual({ kind: "loading" });
    expect(source.requests).toHaveLength(1);
    await settled();
    expect(statusOf(harness, FEED)).toEqual({
      kind: "ready",
      count: 2,
      updatedAt: NOW,
    });
    expect(harness.said()).toEqual([
      {
        text: "Sample points: 2 shown on the map.",
        options: { priority: "polite" },
      },
    ]);
  });

  it("does not load a settled layer again when asked for the same thing", async () => {
    const { harness, loads, source, wanted } = setup();
    source.setFeatures(FEED, [samplePoint("a")]);
    harness.enable(FEED);
    loads.sync(wanted());
    await settled();
    loads.sync(wanted());
    await settled();
    expect(source.requests).toHaveLength(1);
  });

  it("does not load a layer again while its request is in flight", async () => {
    const { harness, loads, source, wanted } = setup();
    source.setFeatures(FEED, [samplePoint("a")]);
    const release = source.hold();
    harness.enable(FEED);
    loads.sync(wanted());
    loads.sync(wanted());
    release();
    await settled();
    expect(source.requests).toHaveLength(1);
  });

  it("cancels a request whose key is no longer wanted, and shows only the new answer", async () => {
    const { harness, loads, source, wanted } = setup();
    source.setFeatures(FEED, [samplePoint("a")]);
    const release = source.hold();
    harness.enable(FEED);
    loads.sync(wanted());
    harness.update((state) => ({ ...state, retries: { [FEED]: 1 } }));
    loads.sync(wanted());
    release();
    await settled();
    expect(source.requests.map((request) => request.signal?.aborted)).toEqual([
      true,
      false,
    ]);
    expect(harness.said()).toHaveLength(1);
  });

  it("asks for fresh data when a refresh made the load, keeps the features on show meanwhile, and not for a retry or a settled layer", async () => {
    const { harness, loads, source, wanted } = setup();
    source.setFeatures(FEED, [samplePoint("a")]);
    harness.enable(FEED);
    loads.sync(wanted());
    await settled();
    harness.update((state) => ({ ...state, refreshes: { [FEED]: 1 } }));
    const release = source.hold();
    loads.sync(wanted());
    expect(harness.getState().results[FEED]).toMatchObject({
      status: { kind: "loading" },
      features: [{ id: "a" }],
    });
    release();
    await settled();
    loads.sync(wanted());
    harness.update((state) => ({ ...state, retries: { [FEED]: 1 } }));
    loads.sync(wanted());
    await settled();
    expect(source.requests.map((request) => request.fresh)).toEqual([
      undefined,
      true,
      undefined,
    ]);
  });

  it("keeps asking for fresh data when a refreshing load is replaced before it answers", async () => {
    const { harness, loads, source, wanted } = setup();
    source.setFeatures(FEED, [samplePoint("a")]);
    harness.enable(FEED);
    loads.sync(wanted());
    await settled();
    harness.update((state) => ({ ...state, refreshes: { [FEED]: 1 } }));
    const release = source.hold();
    loads.sync(wanted());
    harness.update((state) => ({ ...state, retries: { [FEED]: 1 } }));
    loads.sync(wanted());
    release();
    await settled();
    expect(source.requests.map((request) => request.fresh)).toEqual([
      undefined,
      true,
      true,
    ]);
  });

  it("cancels the request of a layer that is no longer wanted at all", async () => {
    const { harness, loads, source, wanted } = setup();
    source.setFeatures(FEED, [samplePoint("a")]);
    const release = source.hold();
    harness.enable(FEED);
    loads.sync(wanted());
    loads.sync([]);
    release();
    await settled();
    expect(source.requests[0]?.signal?.aborted).toBe(true);
    expect(statusOf(harness, FEED)).toEqual({ kind: "loading" });
    expect(harness.said()).toEqual([]);
  });

  it("forgets a settled key that is no longer wanted, so the layer loads again when wanted again", async () => {
    const { harness, loads, source, wanted } = setup();
    source.setFeatures(FEED, [samplePoint("a")]);
    harness.enable(FEED);
    loads.sync(wanted());
    await settled();
    loads.sync([]);
    loads.sync(wanted());
    await settled();
    expect(source.requests).toHaveLength(2);
  });

  it("says a failure assertively, and that the device is offline when it was when the load failed", async () => {
    const { harness, loads, source, knobs, wanted } = setup();
    source.fail(FEED, "network");
    const release = source.hold();
    harness.enable(FEED);
    loads.sync(wanted());
    knobs.offline = true;
    release();
    await settled();
    expect(statusOf(harness, FEED)).toMatchObject({
      kind: "error",
      offline: true,
    });
    expect(harness.said()[0]?.options).toEqual({ priority: "polite" });
  });

  it("says it through the announcer given when the load settles, not when it started", async () => {
    const { harness, loads, source, knobs, wanted } = setup();
    source.setFeatures(FEED, [samplePoint("a")]);
    const release = source.hold();
    harness.enable(FEED);
    loads.sync(wanted());
    const later: string[] = [];
    knobs.announce = (message) => {
      later.push(typeof message === "string" ? message : message.key);
    };
    release();
    await settled();
    expect(harness.said()).toEqual([]);
    expect(later).toHaveLength(1);
  });

  describe("a query layer", () => {
    function queryLayer() {
      const made = setup([SAMPLE_QUERY_LAYER]);
      made.source.setFeatures(QUERY, [samplePoint("a")]);
      made.harness.enable(QUERY);
      made.harness.update((state) => ({
        ...state,
        view: { area: AREA, zoom: 12 },
      }));
      return made;
    }

    it("says each state once, because a pan to another window is not news", async () => {
      const { harness, loads, wanted } = queryLayer();
      loads.remember(wanted());
      loads.sync(wanted());
      await settled();
      harness.update((state) => ({
        ...state,
        retries: { [QUERY]: 1 },
      }));
      loads.sync(wanted());
      await settled();
      expect(harness.said()).toHaveLength(1);
    });

    it("says its state again once it is forgotten", async () => {
      const { harness, loads, wanted } = queryLayer();
      loads.sync(wanted());
      await settled();
      loads.forget([QUERY]);
      harness.update((state) => ({
        ...state,
        retries: { [QUERY]: 1 },
      }));
      loads.sync(wanted());
      await settled();
      expect(harness.said()).toHaveLength(2);
    });

    it("keeps the window it asked for, and forgets it once it asks for nothing", () => {
      const { loads, wanted } = queryLayer();
      expect(loads.windows.size).toBe(0);
      loads.remember(wanted());
      const window = loads.windows.get(QUERY);
      expect(window).toBeDefined();
      loads.remember([]);
      expect(loads.windows.size).toBe(0);
    });
  });

  describe("reportZoomLimits", () => {
    const limited = (zoom: number) => {
      const view = { area: AREA, zoom };
      const limit = viewZoomLimit(SAMPLE_VECTOR_LAYER, view);
      return limit ? [{ definition: SAMPLE_VECTOR_LAYER, limit }] : [];
    };

    it("tells a layer outside its zoom window which way to zoom, once", () => {
      const { harness, loads } = setup([SAMPLE_VECTOR_LAYER]);
      const outside = limited(1);
      expect(outside).toHaveLength(1);
      loads.reportZoomLimits(outside);
      loads.reportZoomLimits(outside);
      expect(harness.said()).toHaveLength(1);
      expect(harness.said()[0]?.options).toEqual({ priority: "polite" });
    });

    it("tells the layer again when it goes out of its window a second time", () => {
      const { harness, loads } = setup([SAMPLE_VECTOR_LAYER]);
      loads.reportZoomLimits(limited(1));
      loads.reportZoomLimits([]);
      loads.reportZoomLimits(limited(1));
      expect(harness.said()).toHaveLength(2);
    });

    it("says it through the announcer it is given at the time", () => {
      const { harness, loads, knobs } = setup([SAMPLE_VECTOR_LAYER]);
      const heard: unknown[] = [];
      knobs.announce = (message) => {
        heard.push(message);
      };
      loads.reportZoomLimits(limited(1));
      expect(heard).toHaveLength(1);
      expect(harness.said()).toEqual([]);
    });
  });

  describe("dispose", () => {
    it("cancels the requests in flight, so their answers show and say nothing", async () => {
      const { harness, loads, source, wanted } = setup();
      source.setFeatures(FEED, [samplePoint("a")]);
      const release = source.hold();
      harness.enable(FEED);
      loads.sync(wanted());
      loads.dispose();
      release();
      await settled();
      expect(source.requests[0]?.signal?.aborted).toBe(true);
      expect(statusOf(harness, FEED)).toEqual({ kind: "loading" });
      expect(harness.said()).toEqual([]);
    });

    it("starts the load again on the next sync, and keeps what already settled", async () => {
      const { harness, loads, source, wanted } = setup([
        SAMPLE_FEED_LAYER,
        { ...SAMPLE_FEED_LAYER, id: "other", name: "Other" },
      ]);
      source.setFeatures(FEED, [samplePoint("a")]);
      source.setFeatures("other", [samplePoint("b")]);
      harness.enable(FEED);
      loads.sync(wanted());
      await settled();
      harness.enable("other");
      const release = source.hold();
      loads.sync(wanted());
      loads.dispose();
      release();
      await settled();
      loads.sync(wanted());
      await settled();
      expect(source.requests.map((request) => request.definition.id)).toEqual([
        FEED,
        "other",
        "other",
      ]);
      expect(statusOf(harness, "other")).toMatchObject({ kind: "ready" });
    });
  });
});
