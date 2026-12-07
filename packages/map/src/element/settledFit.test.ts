// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Bounds } from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChromeSession } from "../chrome/MapChrome/chromeSession";
import { createSettledFit, type FitSession } from "./settledFit";

const BOX: Bounds = { south: 1, west: 2, north: 3, east: 4 };
const OTHER: Bounds = { south: 5, west: 6, north: 7, east: 8 };

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["requestAnimationFrame", "cancelAnimationFrame"],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

/** A session whose toolbar top a test moves, as the chrome does when the toolbar arrives or grows. */
function session(): FitSession & {
  moveToolbar: (top: number | null) => void;
  measure: (edges: { topStartBottom: number; endStackEdge: number }) => void;
} {
  const real = createChromeSession();
  const listeners = new Set<() => void>();
  let toolbarTop: number | null = null;
  let measured: { topStartBottom: number; endStackEdge: number } | null = null;
  const tell = () => {
    for (const listener of [...listeners]) {
      listener();
    }
  };
  return {
    getState: () => ({
      ...real.getState(),
      toolbarTop,
      topStartBottom: measured?.topStartBottom ?? null,
      endStackEdge: measured?.endStackEdge ?? null,
    }),
    measure: (edges) => {
      measured = edges;
      tell();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    moveToolbar: (top) => {
      toolbarTop = top;
      tell();
    },
  };
}

function setup(frames = 2, alive = () => true) {
  const chrome = session();
  const apply = vi.fn();
  const settled = createSettledFit(chrome, apply, frames, alive);
  return { chrome, apply, settled };
}

describe("a fit that settles with the chrome", () => {
  it("fits at once, and not again when the toolbar does not move", () => {
    const { apply, settled } = setup();

    settled.fit(BOX);
    expect(apply).toHaveBeenCalledExactlyOnceWith(BOX);

    vi.advanceTimersToNextFrame();
    vi.advanceTimersToNextFrame();
    vi.advanceTimersToNextFrame();
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it("fits again, once, when the toolbar arrives late", () => {
    const { chrome, apply, settled } = setup();
    settled.fit(BOX);

    chrome.moveToolbar(553);
    expect(apply).toHaveBeenCalledTimes(2);
    expect(apply).toHaveBeenLastCalledWith(BOX);

    chrome.moveToolbar(500);
    expect(apply).toHaveBeenCalledTimes(2);
  });

  it("fits again for a toolbar that was there and grows", () => {
    const { chrome, apply, settled } = setup();
    chrome.moveToolbar(596);
    settled.fit(BOX);

    chrome.moveToolbar(596);
    expect(apply).toHaveBeenCalledTimes(1);
    chrome.moveToolbar(553);
    expect(apply).toHaveBeenCalledTimes(2);
  });

  it("follows a toolbar that arrives in the last frame it waits, and not one after it", () => {
    const { chrome, apply, settled } = setup(2);
    settled.fit(BOX);
    vi.advanceTimersToNextFrame();
    chrome.moveToolbar(553);
    expect(apply).toHaveBeenCalledTimes(2);

    const late = setup(2);
    late.settled.fit(BOX);
    vi.advanceTimersToNextFrame();
    vi.advanceTimersToNextFrame();
    late.chrome.moveToolbar(553);
    expect(late.apply).toHaveBeenCalledTimes(1);
  });

  it("waits the frames it is given: one frame is not two", () => {
    const { chrome, apply, settled } = setup(1);
    settled.fit(BOX);
    vi.advanceTimersToNextFrame();
    chrome.moveToolbar(553);
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it("is replaced by a second call, which the first no longer follows", () => {
    const { chrome, apply, settled } = setup();
    settled.fit(BOX);
    settled.fit(OTHER);
    expect(apply).toHaveBeenCalledTimes(2);

    chrome.moveToolbar(553);

    expect(apply).toHaveBeenCalledTimes(3);
    expect(apply).toHaveBeenLastCalledWith(OTHER);
  });

  it("stops following when it is cancelled, between frames and before the first", () => {
    const first = setup();
    first.settled.fit(BOX);
    first.settled.cancel();
    first.chrome.moveToolbar(553);
    expect(first.apply).toHaveBeenCalledTimes(1);

    const second = setup();
    second.settled.fit(BOX);
    vi.advanceTimersToNextFrame();
    second.settled.cancel();
    second.chrome.moveToolbar(553);
    expect(second.apply).toHaveBeenCalledTimes(1);
  });

  it("can be cancelled with nothing to follow", () => {
    const { settled } = setup();
    expect(() => settled.cancel()).not.toThrow();
  });

  it("fits again, once, when the pill, bar and end stack are first measured after the fit", () => {
    const { chrome, apply, settled } = setup();
    settled.fit(BOX);

    chrome.measure({ topStartBottom: 198, endStackEdge: 60 });
    expect(apply).toHaveBeenCalledTimes(2);

    chrome.measure({ topStartBottom: 240, endStackEdge: 60 });
    expect(apply).toHaveBeenCalledTimes(2);
  });

  it("fits and watches nothing once the map is gone", () => {
    let alive = true;
    const { chrome, apply, settled } = setup(2, () => alive);
    settled.fit(BOX);
    alive = false;
    settled.fit(OTHER);
    chrome.moveToolbar(553);

    expect(apply).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
