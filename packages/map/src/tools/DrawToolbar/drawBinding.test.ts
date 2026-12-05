// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMapAdapter,
  type LatLng,
  type MapEditHandle,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMapBindings } from "../../element/mapBindings";
import { mountDrawBinding } from "../../element/mapBindingsTestHarness";
import type { DrawView } from "./drawView";

const p = (lng: number, lat: number): LatLng => ({ lat, lng });

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const VIEW = { center: { lat: 10, lng: 20 }, zoom: 6, bearing: 0 };

function mount(active = true) {
  const adapter = new FakeMapAdapter();
  adapter.setView(VIEW);
  const view = mountDrawBinding({
    services: createFakeServices(),
    adapter,
    active,
  });
  return { ...view, adapter };
}

const HANDLE: MapEditHandle = {
  id: "shape-1:v:0",
  kind: "vertex",
  position: { lat: 10, lng: 20 },
};

/** A drawing whose callbacks are new functions each time, as a parent that does not memoise them would pass. */
function drawWith(handles: readonly MapEditHandle[]): DrawView {
  return {
    handles,
    onHandleDrag: () => undefined,
    onHandleHover: () => undefined,
  } as unknown as DrawView;
}

describe("the draw binding", () => {
  it("keeps the handles when only the callbacks change, never taking them off in between", () => {
    const adapter = new FakeMapAdapter();
    const handles = [HANDLE];
    const bindings = createMapBindings(adapter, {
      layers: null,
      draw: drawWith(handles),
    });
    expect(adapter.editHandles()).toEqual(handles);
    const setEditHandles = vi.spyOn(adapter, "setEditHandles");

    bindings.update({ layers: null, draw: drawWith(handles) });

    expect(setEditHandles).not.toHaveBeenCalled();
    expect(adapter.editHandles()).toEqual(handles);
  });

  it("gives the adapter the handles of the selected shape", () => {
    const { adapter, draw } = mount();
    expect(adapter.editHandles()).toEqual([]);
    draw().addPoint(p(20, 10));
    draw().addPoint(p(21, 10));
    expect(adapter.editHandles().map((handle) => handle.id)).toEqual([
      "shape-1:v:0",
      "shape-1:v:1",
    ]);
  });

  it("gives it none while the tool is closed", () => {
    const { adapter, draw } = mount(false);
    draw().addPoint(p(20, 10));
    expect(adapter.editHandles()).toEqual([]);
  });

  it("turns a press and drag on a handle into an edit", () => {
    const { adapter, draw } = mount();
    draw().addPoint(p(20, 10));
    draw().addPoint(p(21, 10));
    draw().addPoint(p(20.5, 11));
    draw().finish();
    const target = p(21.5, 10.5);
    adapter.simulatePointerDown(p(21, 10));
    adapter.simulatePointerMove(target);
    adapter.simulatePointerUp(target);
    expect(draw().shapes[0]?.vertices[1]?.lng).toBeCloseTo(21.5, 3);
    expect(draw().selection?.vertex).toBe(1);
  });

  it("follows the mouse over a handle", () => {
    const { adapter, draw } = mount();
    draw().addPoint(p(20, 10));
    adapter.simulatePointerMove(p(20, 10));
    expect(draw().hoveredHandle).toBe("shape-1:v:0");
    adapter.simulatePointerMove(p(25, 15));
    expect(draw().hoveredHandle).toBeNull();
  });

  it("takes the handles away when the map goes", () => {
    const { adapter, draw, unmount } = mount();
    draw().addPoint(p(20, 10));
    unmount();
    expect(adapter.editHandles()).toEqual([]);
  });
});
