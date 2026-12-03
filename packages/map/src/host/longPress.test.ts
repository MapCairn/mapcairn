// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapAdapter } from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createLongPress,
  LONG_PRESS_DELAY_MS,
  LONG_PRESS_TOLERANCE_PX,
  type LongPressPointer,
  type LongPressSource,
} from "./longPress";

const host = {
  getBoundingClientRect: () => ({ left: 10, top: 20 }),
} as HTMLElement;

const adapter = {
  unproject: ({ x, y }: { x: number; y: number }) => ({ lat: y, lng: x }),
} as MapAdapter;

function pointer(overrides: Partial<LongPressPointer> = {}): LongPressPointer {
  return {
    pointerId: 1,
    isPrimary: true,
    button: 0,
    clientX: 110,
    clientY: 120,
    ...overrides,
  };
}

function setUp(overrides: Partial<LongPressSource> = {}) {
  const onLongPress = vi.fn();
  const source: LongPressSource = {
    host,
    getAdapter: () => adapter,
    onLongPress,
    ...overrides,
  };
  return { press: createLongPress(() => source), onLongPress };
}

const contextMenu = (clientX = 110, clientY = 120) => ({
  clientX,
  clientY,
  preventDefault: vi.fn(),
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createLongPress", () => {
  it("fires once after the delay, with the position under the press from the host's corner", () => {
    const { press, onLongPress } = setUp();

    press.onPointerDown(pointer());
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS - 1);
    expect(onLongPress).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(onLongPress).toHaveBeenCalledWith({
      latlng: { lat: 100, lng: 100 },
      point: { x: 100, y: 100 },
    });
  });

  it("is cancelled by moving further than the tolerance, but not by a smaller wander", () => {
    const { press, onLongPress } = setUp();

    press.onPointerDown(pointer());
    press.onPointerMove(pointer({ clientX: 110 + LONG_PRESS_TOLERANCE_PX }));
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);
    expect(onLongPress).toHaveBeenCalledTimes(1);

    press.onPointerDown(pointer());
    press.onPointerMove(
      pointer({ clientX: 110 + LONG_PRESS_TOLERANCE_PX + 1 }),
    );
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("ignores the movement of another pointer", () => {
    const { press, onLongPress } = setUp();

    press.onPointerDown(pointer());
    press.onPointerMove(pointer({ pointerId: 2, clientX: 500 }));
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);

    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("is cancelled by a second pointer, as in a pinch", () => {
    const { press, onLongPress } = setUp();

    press.onPointerDown(pointer());
    press.onPointerDown(pointer({ pointerId: 2, isPrimary: false }));
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("is cancelled when the pointer is released or cancelled, but not by another pointer's release", () => {
    const { press, onLongPress } = setUp();

    press.onPointerDown(pointer());
    press.onPointerUp(pointer());
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);
    press.onPointerDown(pointer());
    press.onPointerCancel(pointer());
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);
    expect(onLongPress).not.toHaveBeenCalled();

    press.onPointerDown(pointer());
    press.onPointerUp(pointer({ pointerId: 2 }));
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("is cancelled by cancel, which is what a moving map calls", () => {
    const { press, onLongPress } = setUp();

    press.onPointerDown(pointer());
    press.cancel();
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("starts a timed press only from the primary button, and only with a handler and an adapter", () => {
    const { press, onLongPress } = setUp();
    press.onPointerDown(pointer({ button: 2 }));
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);

    const noAdapter = setUp({ getAdapter: () => null });
    noAdapter.press.onPointerDown(pointer());
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);

    const noHandler = setUp({ onLongPress: undefined });
    noHandler.press.onPointerDown(pointer());
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);

    expect(onLongPress).not.toHaveBeenCalled();
    expect(noAdapter.onLongPress).not.toHaveBeenCalled();
  });

  it("fires nothing if the host has gone by the time the press is long enough", () => {
    const { press, onLongPress } = setUp({ host: null });

    press.onPointerDown(pointer());
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("fires a context menu at once and suppresses the browser's menu", () => {
    const { press, onLongPress } = setUp();
    const event = contextMenu();

    press.onContextMenu(event);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("leaves the browser's menu alone when there is no handler or no adapter", () => {
    const event = contextMenu();

    setUp({ onLongPress: undefined }).press.onContextMenu(event);
    setUp({ getAdapter: () => null }).press.onContextMenu(event);

    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("fires once when a touch long-press is followed by the context menu Android raises", () => {
    const { press, onLongPress } = setUp();
    press.onPointerDown(pointer());
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);
    const event = contextMenu();

    press.onContextMenu(event);

    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it("takes the context menu's own press instead of a pending timed press", () => {
    const { press, onLongPress } = setUp();
    press.onPointerDown(pointer());

    press.onContextMenu(contextMenu());
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);

    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("has the engine click that follows a long-press consumed once, and a new press clears the flag", () => {
    const { press } = setUp();
    expect(press.consumeClick()).toBe(false);

    press.onPointerDown(pointer());
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);
    expect(press.consumeClick()).toBe(true);
    expect(press.consumeClick()).toBe(false);

    press.onPointerDown(pointer());
    vi.advanceTimersByTime(LONG_PRESS_DELAY_MS);
    press.onPointerDown(pointer());
    expect(press.consumeClick()).toBe(false);
  });
});
