// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  handleDirection,
  releaseVelocity,
  VELOCITY_WINDOW_MS,
} from "./sheetGesture";

describe("handleDirection", () => {
  it("steps up and down for the arrow keys only", () => {
    expect(handleDirection("ArrowUp")).toBe("up");
    expect(handleDirection("ArrowDown")).toBe("down");
    for (const key of ["ArrowLeft", "Home", "Enter", " "]) {
      expect(handleDirection(key)).toBeNull();
    }
  });
});

describe("releaseVelocity", () => {
  it("is positive when the pointer moved up, in px per second", () => {
    const samples = [{ time: 900, y: 500 }];
    expect(releaseVelocity(samples, { time: 1000, y: 480 })).toBe(200);
    expect(releaseVelocity(samples, { time: 1000, y: 520 })).toBe(-200);
  });

  it("measures from the oldest sample inside the window", () => {
    const samples = [
      { time: 1000 - VELOCITY_WINDOW_MS - 1, y: 900 },
      { time: 950, y: 400 },
      { time: 980, y: 390 },
    ];
    expect(releaseVelocity(samples, { time: 1000, y: 380 })).toBe(400);
  });

  it("is zero for a pointer held still for longer than the window", () => {
    expect(
      releaseVelocity([{ time: 500, y: 400 }], { time: 1000, y: 100 }),
    ).toBe(0);
  });

  it("is zero with no samples or for samples at the release's own time", () => {
    expect(releaseVelocity([], { time: 1000, y: 100 })).toBe(0);
    expect(
      releaseVelocity([{ time: 1000, y: 300 }], { time: 1000, y: 100 }),
    ).toBe(0);
  });
});
