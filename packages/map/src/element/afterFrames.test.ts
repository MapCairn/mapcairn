// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { afterFrames } from "./afterFrames";

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["requestAnimationFrame", "cancelAnimationFrame"],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

/** Lets one animation frame pass. */
function frame(): void {
  vi.advanceTimersToNextFrame();
}

describe("afterFrames", () => {
  it("runs the call once the frames have passed, and not before", () => {
    const run = vi.fn();
    afterFrames(2, run);

    frame();
    expect(run).not.toHaveBeenCalled();
    frame();
    expect(run).toHaveBeenCalledTimes(1);
    frame();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("runs after one frame for a count of one", () => {
    const run = vi.fn();
    afterFrames(1, run);

    frame();

    expect(run).toHaveBeenCalledTimes(1);
  });

  it("does not run a call that was cancelled, between frames or before the first", () => {
    const early = vi.fn();
    const late = vi.fn();
    afterFrames(2, early)();
    const cancelLate = afterFrames(2, late);
    frame();
    cancelLate();
    frame();
    frame();

    expect(early).not.toHaveBeenCalled();
    expect(late).not.toHaveBeenCalled();
  });
});
