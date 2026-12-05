// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { DEGREES_TO_RADIANS, RADIANS_TO_DEGREES, wrapBearing } from "./angles";

describe("angles", () => {
  it("converts between degrees and radians", () => {
    expect(180 * DEGREES_TO_RADIANS).toBe(Math.PI);
    expect(Math.PI * RADIANS_TO_DEGREES).toBe(180);
  });

  it("wraps a bearing into [0, 360)", () => {
    expect(wrapBearing(0)).toBe(0);
    expect(wrapBearing(359.5)).toBe(359.5);
    expect(wrapBearing(360)).toBe(0);
    expect(wrapBearing(-90)).toBe(270);
    expect(wrapBearing(725)).toBe(5);
  });
});
