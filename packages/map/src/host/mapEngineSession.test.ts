// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FAKE_RASTER_BASEMAP,
  FAKE_VECTOR_BASEMAP,
  FakeMapAdapter,
  type MapAdapter,
  type MapEngineError,
  type ViewState,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMapEngineSession,
  type MapEngineInputs,
} from "./mapEngineSession";

const VIEW: ViewState = {
  center: { lat: -33.92, lng: 18.42 },
  zoom: 9,
  bearing: 0,
};

let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;
let resizes: ResizeObserverCallback[];
const disconnect = vi.fn();

beforeEach(() => {
  frames = new Map();
  nextFrame = 1;
  resizes = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    const id = nextFrame++;
    frames.set(id, callback);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    frames.delete(id);
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        resizes.push(callback);
      }
      observe() {}
      disconnect = disconnect;
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  disconnect.mockReset();
  document.body.replaceChildren();
});

function flushFrames(): void {
  const queued = [...frames.values()];
  frames.clear();
  for (const callback of queued) {
    callback(0);
  }
}

/** Lets pending mount and `setBasemap` promises settle. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

interface Rig {
  readonly adapters: FakeMapAdapter[];
  readonly calls: {
    readonly applied: string[];
    readonly swapErrors: [MapEngineError, string, string][];
    readonly engineErrors: MapEngineError[];
    readonly views: ViewState[];
    readonly unavailable: string[];
    readonly moveEnds: number[];
    readonly adapterChanges: (MapAdapter | null)[];
  };
  readonly host: HTMLElement;
  readonly slot: HTMLElement;
  readonly session: ReturnType<typeof createMapEngineSession>;
  inputs: (changes?: Partial<MapEngineInputs>) => MapEngineInputs;
}

/** A session over fake adapters, with every callback it makes recorded. */
function rig(
  makeAdapter: (index: number) => FakeMapAdapter = () => new FakeMapAdapter(),
  first: Partial<MapEngineInputs> = {},
): Rig {
  const adapters: FakeMapAdapter[] = [];
  const calls: Rig["calls"] = {
    applied: [],
    swapErrors: [],
    engineErrors: [],
    views: [],
    unavailable: [],
    moveEnds: [],
    adapterChanges: [],
  };
  const host = document.createElement("section");
  host.tabIndex = 0;
  const slot = document.createElement("div");
  host.append(slot);
  document.body.append(host);
  const inputs = (changes: Partial<MapEngineInputs> = {}): MapEngineInputs => ({
    createAdapter: () => {
      const adapter = makeAdapter(adapters.length);
      adapters.push(adapter);
      return adapter;
    },
    basemap: FAKE_RASTER_BASEMAP,
    reducedMotion: false,
    projection: "flat",
    onViewChange: (view) => calls.views.push(view),
    onEngineError: (error) => calls.engineErrors.push(error),
    onBasemapApplied: (basemap) => calls.applied.push(basemap.id),
    onBasemapError: (error, failed, kept) =>
      calls.swapErrors.push([error, failed.id, kept.id]),
    onBasemapUnavailable: (basemap) => calls.unavailable.push(basemap.id),
    onClick: undefined,
    onMoveEnd: () => calls.moveEnds.push(1),
    shouldDropClick: () => false,
    onUserZoom: () => {},
    ...changes,
  });
  const created = inputs(first);
  const session = createMapEngineSession(
    {
      initialView: VIEW,
      engineClassName: "engine",
      adapterChanged: (adapter) => calls.adapterChanges.push(adapter),
    },
    created,
  );
  return {
    adapters,
    calls,
    host,
    slot,
    session,
    inputs: (c) => ({ ...created, ...c }),
  };
}

describe("createMapEngineSession", () => {
  it("draws nothing and creates nothing until it is attached", () => {
    const { session, adapters } = rig();
    expect(adapters).toHaveLength(0);
    expect(session.getSnapshot()).toMatchObject({
      adapter: null,
      hostElement: null,
      loading: true,
      error: null,
      view: VIEW,
    });
  });

  it("mounts one adapter into a fresh element in the slot and reports it", async () => {
    const { session, adapters, host, slot, calls } = rig();
    session.attach(host, slot);
    await settle();
    const snapshot = session.getSnapshot();
    expect(adapters).toHaveLength(1);
    expect(slot.children).toHaveLength(1);
    expect(slot.firstElementChild).toHaveClass("engine");
    expect(snapshot.adapter).toBe(adapters[0]);
    expect(snapshot.hostElement).toBe(slot.firstElementChild);
    expect(calls.adapterChanges).toEqual([adapters[0]]);
    expect(adapters[0]?.keyboardEnabled).toBe(false);
    expect(host.getAttribute("data-zoom")).toBe("9.00");
  });

  it("is listening before it mounts, so a load during the mount counts", async () => {
    const { session, host, slot } = rig();
    session.attach(host, slot);
    await settle();
    expect(session.getSnapshot().loading).toBe(false);
  });

  it("gives the same snapshot until something changes, and tells subscribers when it does", async () => {
    const { session, host, slot, adapters } = rig();
    const listener = vi.fn();
    session.subscribe(listener);
    session.attach(host, slot);
    await settle();
    const before = session.getSnapshot();
    expect(session.getSnapshot()).toBe(before);
    listener.mockClear();
    adapters[0]?.setView({ zoom: 11 });
    flushFrames();
    expect(session.getSnapshot()).not.toBe(before);
    expect(session.getSnapshot().view.zoom).toBe(11);
    expect(host.getAttribute("data-zoom")).toBe("11.00");
    expect(listener).toHaveBeenCalled();
  });

  it("stops telling a subscriber that has unsubscribed", async () => {
    const { session, host, slot } = rig();
    const listener = vi.fn();
    const stop = session.subscribe(listener);
    stop();
    session.attach(host, slot);
    await settle();
    expect(listener).not.toHaveBeenCalled();
  });

  it("follows the view at most once a frame and tells the view change at the end of a move", async () => {
    const { session, host, slot, adapters, calls } = rig();
    session.attach(host, slot);
    await settle();
    adapters[0]?.setView({ zoom: 10 });
    adapters[0]?.setView({ zoom: 12 });
    expect(frames.size).toBe(1);
    flushFrames();
    expect(session.getSnapshot().view.zoom).toBe(12);
    expect(calls.views.map((view) => view.zoom)).toEqual([10, 12]);
    expect(calls.moveEnds.length).toBeGreaterThanOrEqual(2);
  });

  it("works out whether the zoom can go further from the basemap's limits", async () => {
    const { session, host, slot, adapters } = rig();
    session.attach(host, slot);
    await settle();
    const maxZoom = adapters[0]?.getMaxZoom() ?? 0;
    adapters[0]?.setView({ zoom: maxZoom });
    flushFrames();
    expect(session.getSnapshot()).toMatchObject({
      canZoomIn: false,
      canZoomOut: true,
      maxZoom,
    });
  });

  it("applies a basemap chosen while the mount is still in flight as soon as it finishes", async () => {
    const { session, host, slot, adapters, calls, inputs } = rig();
    session.attach(host, slot);
    session.update(inputs({ basemap: FAKE_VECTOR_BASEMAP }));
    await settle();
    expect(adapters[0]?.getMinZoom()).toBe(FAKE_VECTOR_BASEMAP.minZoom);
    expect(calls.applied).toEqual([FAKE_VECTOR_BASEMAP.id]);
  });

  it("swaps the basemap on the mounted adapter without mounting again", async () => {
    const { session, host, slot, adapters, calls, inputs } = rig();
    session.attach(host, slot);
    await settle();
    session.update(inputs({ basemap: FAKE_VECTOR_BASEMAP }));
    await settle();
    expect(adapters).toHaveLength(1);
    expect(calls.applied).toEqual([FAKE_VECTOR_BASEMAP.id]);
    expect(session.getSnapshot().loading).toBe(false);
  });

  it("applies only the latest of two swaps in a row", async () => {
    const { session, host, slot, adapters, calls, inputs } = rig();
    session.attach(host, slot);
    await settle();
    const first = adapters[0]?.deferNextBasemap();
    session.update(inputs({ basemap: FAKE_VECTOR_BASEMAP }));
    session.update(inputs({ basemap: FAKE_RASTER_BASEMAP }));
    first?.resolve();
    await settle();
    expect(calls.applied).not.toContain(FAKE_VECTOR_BASEMAP.id);
  });

  it("keeps the basemap that loaded when a swap fails, with no engine error", async () => {
    const { session, host, slot, adapters, calls, inputs } = rig();
    session.attach(host, slot);
    await settle();
    adapters[0]?.failNextBasemap();
    session.update(inputs({ basemap: FAKE_VECTOR_BASEMAP }));
    await settle();
    expect(calls.swapErrors).toHaveLength(1);
    expect(calls.swapErrors[0]?.slice(1)).toEqual([
      FAKE_VECTOR_BASEMAP.id,
      FAKE_RASTER_BASEMAP.id,
    ]);
    expect(session.getSnapshot().error).toBeNull();
    expect(session.getSnapshot().loading).toBe(false);
    // The next render with the same request does not try it again.
    const setBasemap = vi.spyOn(adapters[0] as FakeMapAdapter, "setBasemap");
    session.update(inputs({ basemap: FAKE_VECTOR_BASEMAP }));
    await settle();
    expect(setBasemap).not.toHaveBeenCalled();
    // Asking for the basemap that is still drawn causes no swap.
    session.update(inputs({ basemap: FAKE_RASTER_BASEMAP }));
    await settle();
    expect(calls.applied).toEqual([]);
  });

  it("reports a mount that fails, and shows no map", async () => {
    const { session, host, slot, calls } = rig(
      () => new FakeMapAdapter({ failMount: "webgl-unavailable" }),
    );
    session.attach(host, slot);
    await settle();
    expect(session.getSnapshot()).toMatchObject({
      adapter: null,
      loading: false,
    });
    expect(session.getSnapshot().error?.kind).toBe("webgl-unavailable");
    expect(calls.engineErrors).toHaveLength(1);
  });

  it("mounts again after a failed load only for a different basemap", async () => {
    const { session, host, slot, adapters, inputs } = rig(
      (index) =>
        new FakeMapAdapter(index === 0 ? { failMount: "load-failed" } : {}),
    );
    session.attach(host, slot);
    await settle();
    expect(session.getSnapshot().error?.kind).toBe("load-failed");
    session.update(inputs());
    await settle();
    expect(adapters).toHaveLength(1);
    session.update(inputs({ basemap: FAKE_VECTOR_BASEMAP }));
    await settle();
    expect(adapters).toHaveLength(2);
    expect(session.getSnapshot()).toMatchObject({ error: null });
    expect(session.getSnapshot().adapter).toBe(adapters[1]);
  });

  it("does not mount again by itself after another kind of failure", async () => {
    const { session, host, slot, adapters, inputs } = rig(
      () => new FakeMapAdapter({ failMount: "webgl-unavailable" }),
    );
    session.attach(host, slot);
    await settle();
    session.update(inputs({ basemap: FAKE_VECTOR_BASEMAP }));
    await settle();
    expect(adapters).toHaveLength(1);
  });

  it("mounts again on retry after an engine error, and swaps again when there is none", async () => {
    const { session, host, slot, adapters, calls } = rig((index) =>
      index === 0
        ? new FakeMapAdapter({ failMount: "webgl-unavailable" })
        : new FakeMapAdapter(),
    );
    session.attach(host, slot);
    await settle();
    session.getSnapshot().retry();
    await settle();
    expect(adapters).toHaveLength(2);
    expect(slot.children).toHaveLength(1);
    expect(session.getSnapshot().error).toBeNull();
    adapters[1]?.failNextBasemap();
    session.getSnapshot().retry();
    await settle();
    expect(calls.swapErrors).toHaveLength(1);
    session.getSnapshot().retry();
    await settle();
    expect(calls.applied).toEqual([FAKE_RASTER_BASEMAP.id]);
  });

  it("reports an engine that stops after it loaded, like a failed mount", async () => {
    const { session, host, slot, adapters, calls } = rig();
    session.attach(host, slot);
    await settle();
    adapters[0]?.simulateFatalError();
    expect(session.getSnapshot().error?.kind).toBe("stopped");
    expect(calls.engineErrors).toHaveLength(1);
  });

  it("starts a new engine when another basemap is chosen after the engine stopped", async () => {
    const { session, host, slot, adapters, inputs } = rig();
    session.attach(host, slot);
    await settle();
    adapters[0]?.simulateFatalError();
    session.update(inputs({ basemap: FAKE_VECTOR_BASEMAP }));
    await settle();
    expect(adapters).toHaveLength(2);
    expect(adapters[0]?.destroyed).toBe(true);
    expect(session.getSnapshot().error).toBeNull();
  });

  it("tracks tiles that failed until a later load has none failing", async () => {
    const { session, host, slot, adapters } = rig();
    session.attach(host, slot);
    await settle();
    adapters[0]?.simulateLoading(true);
    adapters[0]?.simulateTileError();
    expect(session.getSnapshot()).toMatchObject({
      tileError: true,
      loading: true,
    });
    adapters[0]?.simulateLoading(false);
    expect(session.getSnapshot().tileError).toBe(true);
    adapters[0]?.simulateLoading(true);
    adapters[0]?.simulateLoading(false);
    expect(session.getSnapshot()).toMatchObject({
      tileError: false,
      loading: false,
    });
  });

  it("passes a click on unless a long press has just used it", async () => {
    const clicks: unknown[] = [];
    let dropping = true;
    const { session, host, slot, adapters } = rig(undefined, {
      onClick: (event) => clicks.push(event),
      shouldDropClick: () => dropping,
    });
    session.attach(host, slot);
    await settle();
    adapters[0]?.simulateClick({ lat: 1, lng: 2 });
    expect(clicks).toHaveLength(0);
    dropping = false;
    adapters[0]?.simulateClick({ lat: 1, lng: 2 });
    expect(clicks).toHaveLength(1);
  });

  it("tells a zoom the person made, and a basemap that is down", async () => {
    const zooms = vi.fn();
    const { session, host, slot, adapters, calls } = rig(undefined, {
      onUserZoom: zooms,
    });
    session.attach(host, slot);
    await settle();
    adapters[0]?.simulateUserZoom(10);
    expect(zooms).toHaveBeenCalledTimes(1);
    adapters[0]?.simulateBasemapUnavailable();
    expect(calls.unavailable).toEqual([FAKE_RASTER_BASEMAP.id]);
  });

  it("gives the adapter the motion and shape it is asked for", async () => {
    const { session, host, slot, adapters, inputs } = rig();
    session.attach(host, slot);
    await settle();
    session.update(inputs({ reducedMotion: true, projection: "globe" }));
    expect(adapters[0]?.animationEnabled).toBe(false);
    expect(adapters[0]?.projection).toBe("globe");
    expect(session.getSnapshot().projection).toBe("globe");
    expect(frames.size).toBe(1);
  });

  it("projects again when the host is resized", async () => {
    const { session, host, slot } = rig();
    session.attach(host, slot);
    await settle();
    const before = session.getSnapshot();
    for (const callback of resizes) {
      callback([], {} as ResizeObserver);
    }
    flushFrames();
    expect(session.getSnapshot()).not.toBe(before);
  });

  it("ignores a mount that finishes after it was detached", async () => {
    const { session, host, slot, adapters, calls } = rig();
    session.attach(host, slot);
    session.detach();
    await settle();
    expect(adapters[0]?.destroyed).toBe(true);
    expect(slot.children).toHaveLength(0);
    expect(session.getSnapshot().adapter).toBeNull();
    expect(calls.adapterChanges).toEqual([]);
  });

  it("moves focus to the region before it removes the engine element", async () => {
    const { session, host, slot, calls } = rig();
    session.attach(host, slot);
    await settle();
    const inner = document.createElement("canvas");
    inner.tabIndex = 0;
    slot.firstElementChild?.append(inner);
    inner.focus();
    session.detach();
    expect(document.activeElement).toBe(host);
    expect(slot.children).toHaveLength(0);
    expect(calls.adapterChanges).toEqual([expect.anything(), null]);
  });

  it("tears down fully on detach and starts again on attach", async () => {
    const { session, host, slot, adapters, calls } = rig();
    session.attach(host, slot);
    await settle();
    adapters[0]?.setView({ zoom: 10 });
    session.detach();
    expect(frames.size).toBe(0);
    expect(disconnect).toHaveBeenCalled();
    expect(adapters[0]?.destroyed).toBe(true);
    expect(calls.moveEnds.length).toBeGreaterThan(0);
    expect(session.getSnapshot().adapter).toBeNull();
    session.attach(host, slot);
    await settle();
    expect(adapters).toHaveLength(2);
    // The next mount starts from the last view the first one reported.
    expect(adapters[1]?.getView().zoom).toBe(10);
  });

  it("keeps the last snapshot's focus helper on the region", async () => {
    const { session, host, slot } = rig();
    session.attach(host, slot);
    await settle();
    session.getSnapshot().focusMap();
    expect(document.activeElement).toBe(host);
  });

  it("hears nothing from an engine after it was taken down, even one that keeps its listeners", async () => {
    const { session, host, slot, adapters, calls } = rig(
      () => new StubbornAdapter(),
    );
    session.attach(host, slot);
    await settle();
    session.detach();
    const adapter = adapters[0] as FakeMapAdapter;
    adapter.simulateBasemapUnavailable();
    adapter.simulateFatalError();
    adapter.simulateTileError();
    expect(calls.unavailable).toEqual([]);
    expect(calls.engineErrors).toEqual([]);
    expect(session.getSnapshot().error).toBeNull();
    expect(session.getSnapshot().tileError).toBe(false);
  });

  it("keeps only the latest mount when it is taken down and started again while one is in flight", async () => {
    const { session, host, slot, adapters, calls } = rig();
    session.attach(host, slot);
    session.detach();
    session.attach(host, slot);
    await settle();
    expect(adapters).toHaveLength(2);
    expect(slot.children).toHaveLength(1);
    expect(session.getSnapshot().adapter).toBe(adapters[1]);
    expect(calls.adapterChanges).toEqual([adapters[1]]);
  });

  it("does nothing on retry while a mount is in flight and has not failed", async () => {
    const { session, host, slot, adapters } = rig();
    session.attach(host, slot);
    session.getSnapshot().retry();
    await settle();
    expect(adapters).toHaveLength(1);
    expect(session.getSnapshot().adapter).toBe(adapters[0]);
  });

  it("holds what it is told before it is attached, and mounts with it", async () => {
    const { session, host, slot, adapters, inputs } = rig();
    session.update(inputs({ basemap: FAKE_VECTOR_BASEMAP }));
    expect(adapters).toHaveLength(0);
    expect(session.getSnapshot().minZoom).toBe(FAKE_VECTOR_BASEMAP.minZoom);
    session.attach(host, slot);
    await settle();
    expect(adapters).toHaveLength(1);
    expect(adapters[0]?.getMinZoom()).toBe(FAKE_VECTOR_BASEMAP.minZoom);
  });

  it("ends a pending long press before it tells the view change", async () => {
    const order: string[] = [];
    const { session, host, slot, adapters } = rig(undefined, {
      onMoveEnd: () => order.push("move end"),
      onViewChange: () => order.push("view change"),
    });
    session.attach(host, slot);
    await settle();
    adapters[0]?.setView({ zoom: 11 });
    expect(order).toEqual(["move end", "view change"]);
  });
});

/** An adapter whose `destroy` leaves its listeners, as an engine might. */
class StubbornAdapter extends FakeMapAdapter {
  override destroy(): void {
    // Nothing is cleared: the session must stop listening itself.
  }
}
