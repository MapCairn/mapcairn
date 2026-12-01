// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createScaleFade, SCALE_BAR_IDLE_MS } from "./scaleFade";

function setUp() {
  const changed = vi.fn();
  return { changed, fade: createScaleFade(changed) };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createScaleFade", () => {
  it("is idle once the zoom has stayed the same for the idle delay", () => {
    const { fade, changed } = setUp();
    fade.update({ canFade: true, zoom: 12 });
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS - 1);
    expect(fade.idle).toBe(false);

    vi.advanceTimersByTime(1);

    expect(fade.idle).toBe(true);
    expect(changed).toHaveBeenCalledOnce();
  });

  it("does not start its wait again for the same zoom reported again", () => {
    const { fade } = setUp();
    fade.update({ canFade: true, zoom: 12 });
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS - 1);

    fade.update({ canFade: true, zoom: 12 });
    vi.advanceTimersByTime(1);

    expect(fade.idle).toBe(true);
  });

  it("comes back on a new zoom and waits again", () => {
    const { fade } = setUp();
    fade.update({ canFade: true, zoom: 12 });
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS);

    fade.update({ canFade: true, zoom: 13 });
    expect(fade.idle).toBe(false);

    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS);
    expect(fade.idle).toBe(true);
  });

  it("is never idle, and counts no time, while it may not fade", () => {
    const { fade } = setUp();
    fade.update({ canFade: false, zoom: 12 });

    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS * 3);

    expect(fade.idle).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("calls the wait off when it may no longer fade, and waits in full when it may again", () => {
    const { fade } = setUp();
    fade.update({ canFade: true, zoom: 12 });
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS - 1);

    fade.update({ canFade: false, zoom: 12 });
    fade.update({ canFade: true, zoom: 12 });
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS - 1);
    expect(fade.idle).toBe(false);

    vi.advanceTimersByTime(1);
    expect(fade.idle).toBe(true);
  });

  it("stops its timer when disposed, and takes it up on the next update", () => {
    const { fade, changed } = setUp();
    fade.update({ canFade: true, zoom: 12 });

    fade.dispose();
    expect(vi.getTimerCount()).toBe(0);
    expect(changed).not.toHaveBeenCalled();

    fade.update({ canFade: true, zoom: 12 });
    vi.advanceTimersByTime(SCALE_BAR_IDLE_MS);
    expect(fade.idle).toBe(true);
  });
});
