// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { screenRadiusForMeters } from "./geometry";

describe("screenRadiusForMeters", () => {
  it("divides the distance by the ground resolution", () => {
    expect(screenRadiusForMeters(100, 2)).toBe(50);
  });

  it("never returns less than the minimum", () => {
    expect(screenRadiusForMeters(1, 10, 8)).toBe(8);
    expect(screenRadiusForMeters(1000, 10, 8)).toBe(100);
  });

  it("returns the minimum for a resolution or distance that makes no sense", () => {
    expect(screenRadiusForMeters(100, 0, 3)).toBe(3);
    expect(screenRadiusForMeters(100, Number.NaN)).toBe(0);
    expect(screenRadiusForMeters(-5, 1, 2)).toBe(2);
    expect(screenRadiusForMeters(Number.POSITIVE_INFINITY, 1)).toBe(0);
  });
});
