// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapEditHandle, MapHandleDrag } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { bindDrawToAdapter, type DrawBindingAdapter } from "./drawMapBinding";

const HANDLE_A: MapEditHandle = {
  id: "shape-1:v:0",
  kind: "vertex",
  position: { lat: 10, lng: 20 },
};
const HANDLE_B: MapEditHandle = {
  id: "shape-1:v:1",
  kind: "vertex",
  position: { lat: 11, lng: 21 },
};

/** An adapter that records what it was given and lets a test fire the events it was asked to hear. */
function stubAdapter() {
  const listeners = {
    handleDrag: new Set<(drag: MapHandleDrag) => void>(),
    handleHover: new Set<(id: string | null) => void>(),
  };
  const setEditHandles = vi.fn<DrawBindingAdapter["setEditHandles"]>();
  const adapter = {
    setEditHandles,
    on(event: string, handler: never) {
      const set = listeners[event as keyof typeof listeners] as Set<unknown>;
      set.add(handler);
      return () => set.delete(handler);
    },
  } as unknown as DrawBindingAdapter;
  return { adapter, listeners, setEditHandles };
}

const DRAG: MapHandleDrag = {
  id: HANDLE_A.id,
  phase: "start",
  latlng: { lat: 10, lng: 20 },
  moved: false,
};

describe("bindDrawToAdapter", () => {
  it("gives the adapter the handles it starts with", () => {
    const { adapter, setEditHandles } = stubAdapter();
    bindDrawToAdapter(adapter, {
      handles: [HANDLE_A],
      onHandleDrag: vi.fn(),
      onHandleHover: vi.fn(),
    });
    expect(setEditHandles).toHaveBeenLastCalledWith([HANDLE_A]);
  });

  it("gives the adapter new handles when they change", () => {
    const { adapter, setEditHandles } = stubAdapter();
    const binding = bindDrawToAdapter(adapter, {
      handles: [HANDLE_A],
      onHandleDrag: vi.fn(),
      onHandleHover: vi.fn(),
    });
    binding.setHandles([HANDLE_A, HANDLE_B]);
    expect(setEditHandles).toHaveBeenLastCalledWith([HANDLE_A, HANDLE_B]);
  });

  it("does not give the adapter the handles it already has", () => {
    const { adapter, setEditHandles } = stubAdapter();
    const handles = [HANDLE_A];
    const binding = bindDrawToAdapter(adapter, {
      handles,
      onHandleDrag: vi.fn(),
      onHandleHover: vi.fn(),
    });
    binding.setHandles(handles);
    expect(setEditHandles).toHaveBeenCalledTimes(1);
  });

  it("passes a press on a handle and a hover to the tool", () => {
    const { adapter, listeners } = stubAdapter();
    const onHandleDrag = vi.fn();
    const onHandleHover = vi.fn();
    bindDrawToAdapter(adapter, { handles: [], onHandleDrag, onHandleHover });
    for (const listen of listeners.handleDrag) {
      listen(DRAG);
    }
    for (const listen of listeners.handleHover) {
      listen(HANDLE_A.id);
    }
    expect(onHandleDrag).toHaveBeenCalledWith(DRAG);
    expect(onHandleHover).toHaveBeenCalledWith(HANDLE_A.id);
  });

  it("stops listening and takes the handles away when disposed", () => {
    const { adapter, listeners, setEditHandles } = stubAdapter();
    const onHandleDrag = vi.fn();
    const onHandleHover = vi.fn();
    const binding = bindDrawToAdapter(adapter, {
      handles: [HANDLE_A],
      onHandleDrag,
      onHandleHover,
    });
    binding.dispose();
    expect(listeners.handleDrag.size).toBe(0);
    expect(listeners.handleHover.size).toBe(0);
    expect(setEditHandles).toHaveBeenLastCalledWith([]);
  });

  it("gives a disposed binding's adapter nothing more", () => {
    const { adapter, setEditHandles } = stubAdapter();
    const binding = bindDrawToAdapter(adapter, {
      handles: [],
      onHandleDrag: vi.fn(),
      onHandleHover: vi.fn(),
    });
    binding.dispose();
    setEditHandles.mockClear();
    binding.setHandles([HANDLE_A]);
    binding.dispose();
    expect(setEditHandles).not.toHaveBeenCalled();
  });
});
