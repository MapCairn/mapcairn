// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  FakeMapAdapter,
  type MapAdapter,
  type MapEditHandle,
  SAMPLE_FEED_LAYER,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createDataLayersHarness, NOW } from "../layers/dataLayersHarness";
import { createDataLayersSession } from "../layers/dataLayersSession";
import type { MapBindingsInputs } from "./mapBindings";
import { useMapBindings } from "./useMapBindings";

const IMAGERY = SAMPLE_TILE_LAYER.id;
const HANDLE: MapEditHandle = {
  id: "shape-1:v:0",
  kind: "vertex",
  position: { lat: 10, lng: 20 },
};

function sessionOf(harness = createDataLayersHarness()) {
  const { services } = harness;
  const session = createDataLayersSession({
    catalogue: services.layers,
    layerSource: services.fakes.layerSource,
    now: () => NOW,
    announce: () => harness.announce,
    isOffline: () => false,
  });
  session.connect();
  return { session, messages: services.messages };
}

function setup() {
  const first = sessionOf();
  const second = sessionOf();
  first.session.setEnabled(IMAGERY, true);
  const inputs = (
    from: ReturnType<typeof sessionOf>,
    over: Partial<MapBindingsInputs["draw"]> = {},
  ): MapBindingsInputs => ({
    layers: {
      session: from.session,
      options: {
        messages: from.messages,
        formatters: createFormatterRegistry(),
        ignoreTaps: false,
      },
    },
    draw: {
      handles: [HANDLE],
      onHandleDrag: () => undefined,
      onHandleHover: () => undefined,
      ...over,
    },
  });
  return { first, second, inputs };
}

const drawnIds = (adapter: FakeMapAdapter) =>
  adapter.drawnLayers().map(({ id }) => id);

describe("useMapBindings", () => {
  it("connects once the engine exists, and not before", () => {
    const { first, inputs } = setup();
    const adapter = new FakeMapAdapter();

    const view = renderHook(
      ({ engine }: { engine: MapAdapter | null }) =>
        useMapBindings(engine, inputs(first)),
      { initialProps: { engine: null as MapAdapter | null } },
    );
    expect(drawnIds(adapter)).toEqual([]);

    view.rerender({ engine: adapter });
    expect(drawnIds(adapter)).toEqual([IMAGERY]);
    expect(adapter.editHandles()).toEqual([HANDLE]);
  });

  it("stops the bindings on the old engine and starts them on the new one", () => {
    const { first, inputs } = setup();
    const before = new FakeMapAdapter();
    const after = new FakeMapAdapter();
    const view = renderHook(
      ({ engine }: { engine: MapAdapter }) =>
        useMapBindings(engine, inputs(first)),
      { initialProps: { engine: before as MapAdapter } },
    );

    view.rerender({ engine: after });

    expect(drawnIds(before)).toEqual([]);
    expect(before.editHandles()).toEqual([]);
    expect(drawnIds(after)).toEqual([IMAGERY]);
    expect(after.editHandles()).toEqual([HANDLE]);
  });

  it("stops the old bindings and starts new ones, once, for a different layers session", () => {
    const { first, second, inputs } = setup();
    second.session.setEnabled(SAMPLE_FEED_LAYER.id, true);
    const adapter = new FakeMapAdapter();
    const view = renderHook(
      ({ from }: { from: ReturnType<typeof sessionOf> }) =>
        useMapBindings(adapter, inputs(from)),
      { initialProps: { from: first } },
    );
    const setEditHandles = vi.spyOn(adapter, "setEditHandles");

    view.rerender({ from: second });

    expect(drawnIds(adapter)).not.toContain(IMAGERY);
    expect(setEditHandles.mock.calls).toEqual([[[]], [[HANDLE]]]);
  });

  it("takes the layers and the handles off the map when it unmounts", () => {
    const { first, inputs } = setup();
    const adapter = new FakeMapAdapter();
    const view = renderHook(() => useMapBindings(adapter, inputs(first)));
    expect(drawnIds(adapter)).toEqual([IMAGERY]);

    view.unmount();

    expect(drawnIds(adapter)).toEqual([]);
    expect(adapter.editHandles()).toEqual([]);
  });

  it("gives the bindings new inputs after a render, without reconnecting", () => {
    const { first, inputs } = setup();
    const adapter = new FakeMapAdapter();
    const next: MapEditHandle = { ...HANDLE, id: "shape-1:v:1" };
    const view = renderHook(
      ({ handles }: { handles: readonly MapEditHandle[] }) =>
        useMapBindings(adapter, inputs(first, { handles })),
      { initialProps: { handles: [HANDLE] as readonly MapEditHandle[] } },
    );
    const setEditHandles = vi.spyOn(adapter, "setEditHandles");

    view.rerender({ handles: [next] });

    expect(setEditHandles.mock.calls).toEqual([[[next]]]);
  });
});
