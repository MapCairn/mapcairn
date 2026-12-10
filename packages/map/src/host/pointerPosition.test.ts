// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapAdapter } from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPointerPosition,
  type PointerPositionSource,
} from "./pointerPosition";
import {
  CREDITS_POPOVER_CHROME,
  CURSOR_READOUT_CHROME,
} from "./pointerTargets";

const host = {
  getBoundingClientRect: () => ({ left: 10, top: 20 }),
} as HTMLElement;

const adapter = {
  unproject: ({ x, y }: { x: number; y: number }) => ({ lat: y, lng: x }),
} as MapAdapter;

function setUp(overrides: Partial<PointerPositionSource> = {}) {
  const onPointerMove = vi.fn();
  const source: PointerPositionSource = {
    host,
    getAdapter: () => adapter,
    onPointerMove,
    ...overrides,
  };
  return { position: createPointerPosition(() => source), onPointerMove };
}

const mouse = (clientX: number, clientY: number) => ({
  pointerType: "mouse",
  clientX,
  clientY,
});

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["requestAnimationFrame", "cancelAnimationFrame"],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createPointerPosition", () => {
  it("reports the position under the pointer from the host's corner, at most once a frame, with the latest position", () => {
    const { position, onPointerMove } = setUp();

    position.onPointerMove(mouse(110, 120));
    position.onPointerMove(mouse(210, 220));
    expect(onPointerMove).not.toHaveBeenCalled();
    vi.advanceTimersToNextFrame();

    expect(onPointerMove).toHaveBeenCalledTimes(1);
    expect(onPointerMove).toHaveBeenCalledWith({ lat: 200, lng: 200 });
    position.onPointerMove(mouse(110, 120));
    vi.advanceTimersToNextFrame();
    expect(onPointerMove).toHaveBeenCalledTimes(2);
  });

  it("ignores touch, which has no hover position", () => {
    const { position, onPointerMove } = setUp();

    position.onPointerMove({ ...mouse(110, 120), pointerType: "touch" });
    position.onPointerLeave({ pointerType: "touch", relatedTarget: null });
    vi.advanceTimersToNextFrame();

    expect(onPointerMove).not.toHaveBeenCalled();
  });

  it("reports nothing without a handler, an adapter or a host", () => {
    const { position } = setUp({ onPointerMove: undefined });
    position.onPointerMove(mouse(110, 120));
    vi.advanceTimersToNextFrame();

    const noAdapter = setUp({ getAdapter: () => null });
    noAdapter.position.onPointerMove(mouse(110, 120));
    vi.advanceTimersToNextFrame();

    const noHost = setUp({ host: null });
    noHost.position.onPointerMove(mouse(110, 120));
    vi.advanceTimersToNextFrame();

    expect(noAdapter.onPointerMove).not.toHaveBeenCalled();
    expect(noHost.onPointerMove).not.toHaveBeenCalled();
  });

  it("reports null when the pointer leaves, and drops the pending frame", () => {
    const { position, onPointerMove } = setUp();

    position.onPointerMove(mouse(110, 120));
    position.onPointerLeave({ pointerType: "mouse", relatedTarget: null });
    vi.advanceTimersToNextFrame();

    expect(onPointerMove).toHaveBeenCalledTimes(1);
    expect(onPointerMove).toHaveBeenCalledWith(null);
  });

  it("keeps the last position when the pointer leaves onto the cursor readout", () => {
    const { position, onPointerMove } = setUp();
    const readout = document.createElement("div");
    readout.setAttribute("data-chrome", CURSOR_READOUT_CHROME);
    document.body.append(readout);

    position.onPointerLeave({ pointerType: "mouse", relatedTarget: readout });

    expect(onPointerMove).not.toHaveBeenCalled();
    readout.remove();
  });

  it("keeps the last position when the pointer leaves onto the open credits popover", () => {
    const { position, onPointerMove } = setUp();
    const popover = document.createElement("section");
    popover.setAttribute("data-chrome", CREDITS_POPOVER_CHROME);
    const link = document.createElement("a");
    popover.append(link);
    document.body.append(popover);

    position.onPointerLeave({ pointerType: "mouse", relatedTarget: link });

    expect(onPointerMove).not.toHaveBeenCalled();
    popover.remove();
  });

  it("drops a pending frame when it is disposed", () => {
    const { position, onPointerMove } = setUp();

    position.onPointerMove(mouse(110, 120));
    position.dispose();
    vi.advanceTimersToNextFrame();

    expect(onPointerMove).not.toHaveBeenCalled();
  });
});
