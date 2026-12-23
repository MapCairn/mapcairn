// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  FakeMapAdapter,
  type MapEditHandle,
  type MapHandleDrag,
  SAMPLE_TILE_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { createDataLayersHarness, NOW } from "../layers/dataLayersHarness";
import { createDataLayersSession } from "../layers/dataLayersSession";
import { createMapBindings, type MapBindingsInputs } from "./mapBindings";

const IMAGERY = SAMPLE_TILE_LAYER.id;
const POINTS = "sample-points";
const HANDLE: MapEditHandle = {
  id: "shape-1:v:0",
  kind: "vertex",
  position: { lat: 10, lng: 20 },
};

function setup() {
  const harness = createDataLayersHarness();
  const { services } = harness;
  const session = createDataLayersSession({
    catalog: services.layers,
    layerSource: services.fakes.layerSource,
    now: () => NOW,
    announce: () => harness.announce,
    isOffline: () => false,
  });
  session.connect();
  const adapter = new FakeMapAdapter();
  const inputs = (
    given: {
      ignoreTaps?: boolean;
      onFeatureClick?: () => void;
      handles?: readonly MapEditHandle[];
      onHandleHover?: (id: string | null) => void;
      withLayers?: boolean;
    } = {},
  ): MapBindingsInputs => ({
    layers:
      given.withLayers === false
        ? null
        : {
            session,
            options: {
              messages: services.messages,
              formatters: createFormatterRegistry(),
              ignoreTaps: given.ignoreTaps ?? false,
              onFeatureClick: given.onFeatureClick,
            },
          },
    draw: {
      handles: given.handles ?? [],
      onHandleDrag: () => undefined,
      onHandleHover: given.onHandleHover ?? (() => undefined),
    },
  });
  return { adapter, session, source: services.fakes.layerSource, inputs };
}

const drawnIds = (adapter: FakeMapAdapter) =>
  adapter.drawnLayers().map(({ id }) => id);

describe("createMapBindings", () => {
  it("draws the layers that are on, and gives the adapter the handles", () => {
    const { adapter, session, inputs } = setup();
    session.setEnabled(IMAGERY, true);

    createMapBindings(adapter, inputs({ handles: [HANDLE] }));

    expect(drawnIds(adapter)).toEqual([IMAGERY]);
    expect(adapter.editHandles()).toEqual([HANDLE]);
  });

  it("draws no layers for a map with none, and still connects the draw tool", () => {
    const { adapter, session, inputs } = setup();
    session.setEnabled(IMAGERY, true);

    createMapBindings(
      adapter,
      inputs({ withLayers: false, handles: [HANDLE] }),
    );

    expect(drawnIds(adapter)).toEqual([]);
    expect(adapter.editHandles()).toEqual([HANDLE]);
  });

  it("takes in new handles", () => {
    const { adapter, inputs } = setup();
    const bindings = createMapBindings(adapter, inputs());

    bindings.update(inputs({ handles: [HANDLE] }));

    expect(adapter.editHandles()).toEqual([HANDLE]);
  });

  it("calls the latest callback for a handle without clearing the handles", () => {
    const { adapter, inputs } = setup();
    const first = vi.fn();
    const second = vi.fn();
    const handles = [HANDLE];
    const bindings = createMapBindings(
      adapter,
      inputs({ handles, onHandleHover: first }),
    );
    const setEditHandles = vi.spyOn(adapter, "setEditHandles");

    bindings.update(inputs({ handles, onHandleHover: second }));
    adapter.simulatePointerMove(HANDLE.position);

    expect(setEditHandles).not.toHaveBeenCalled();
    expect(adapter.editHandles()).toEqual(handles);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(HANDLE.id);
  });

  it("routes a press on a handle to the latest drag callback", () => {
    const { adapter, inputs } = setup();
    const first = vi.fn();
    const second = vi.fn();
    const withDrag = (onHandleDrag: (drag: MapHandleDrag) => void) => {
      const given = inputs({ handles: [HANDLE] });
      return { ...given, draw: { ...given.draw, onHandleDrag } };
    };
    const bindings = createMapBindings(adapter, withDrag(first));

    bindings.update(withDrag(second));
    adapter.simulatePointerDown(HANDLE.position);

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalled();
  });

  it("ignores new inputs once stopped", () => {
    const { adapter, session, inputs } = setup();
    const bindings = createMapBindings(adapter, inputs());
    bindings.stop();

    session.setEnabled(IMAGERY, true);
    bindings.update(inputs({ handles: [HANDLE] }));

    expect(adapter.editHandles()).toEqual([]);
    expect(drawnIds(adapter)).toEqual([]);
  });

  it("takes in new layer options: a tap counts again once taps stop meaning something else", async () => {
    const { adapter, session, source, inputs } = setup();
    source.setFeatures(POINTS, [samplePoint("a")]);
    session.setEnabled(POINTS, true);
    const onFeatureClick = vi.fn();
    const bindings = createMapBindings(
      adapter,
      inputs({ ignoreTaps: true, onFeatureClick }),
    );
    await vi.waitFor(() => expect(drawnIds(adapter)).toEqual([POINTS]));

    adapter.simulateFeatureClick(POINTS, "a");
    expect(onFeatureClick).not.toHaveBeenCalled();

    bindings.update(inputs({ ignoreTaps: false, onFeatureClick }));
    adapter.simulateFeatureClick(POINTS, "a");
    expect(onFeatureClick).toHaveBeenCalledTimes(1);
  });

  it("takes the layers and the handles off the map when stopped, and is safe to stop twice", () => {
    const { adapter, session, inputs } = setup();
    session.setEnabled(IMAGERY, true);
    const bindings = createMapBindings(adapter, inputs({ handles: [HANDLE] }));

    bindings.stop();
    bindings.stop();

    expect(drawnIds(adapter)).toEqual([]);
    expect(adapter.editHandles()).toEqual([]);
  });
});
