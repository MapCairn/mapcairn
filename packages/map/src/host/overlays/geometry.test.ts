// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { screenRadiusForMetres } from "./geometry";

describe("screenRadiusForMetres", () => {
  it("divides the distance by the ground resolution", () => {
    expect(screenRadiusForMetres(100, 2)).toBe(50);
  });

  it("never returns less than the minimum", () => {
    expect(screenRadiusForMetres(1, 10, 8)).toBe(8);
    expect(screenRadiusForMetres(1000, 10, 8)).toBe(100);
  });

  it("returns the minimum for a resolution or distance that makes no sense", () => {
    expect(screenRadiusForMetres(100, 0, 3)).toBe(3);
    expect(screenRadiusForMetres(100, Number.NaN)).toBe(0);
    expect(screenRadiusForMetres(-5, 1, 2)).toBe(2);
    expect(screenRadiusForMetres(Number.POSITIVE_INFINITY, 1)).toBe(0);
  });
});
