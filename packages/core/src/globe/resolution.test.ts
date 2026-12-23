// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { mapMetersPerPixel } from "./resolution";

/** 156,543.034 m/px at the equator at normalized zoom 0, over 2 ** 4. */
const EQUATOR_AT_ZOOM_4 = 9783.939_620_502_561;

describe("mapMetersPerPixel", () => {
  it("gives the same scale at the view center on both shapes", () => {
    for (const projection of ["flat", "globe"] as const) {
      expect(mapMetersPerPixel(projection, 0, 0, 4)).toBeCloseTo(
        EQUATOR_AT_ZOOM_4,
        6,
      );
      expect(mapMetersPerPixel(projection, -60, -60, 4)).toBeCloseTo(
        EQUATOR_AT_ZOOM_4 / 2,
        6,
      );
    }
  });

  it("shrinks with latitude away from the center on a flat map", () => {
    expect(mapMetersPerPixel("flat", -60, 0, 4)).toBeCloseTo(
      EQUATOR_AT_ZOOM_4 / 2,
      6,
    );
  });

  it("keeps the center's scale everywhere on a globe", () => {
    expect(mapMetersPerPixel("globe", -60, 0, 4)).toBeCloseTo(
      EQUATOR_AT_ZOOM_4,
      6,
    );
    expect(mapMetersPerPixel("globe", 0, -60, 4)).toBeCloseTo(
      EQUATOR_AT_ZOOM_4 / 2,
      6,
    );
  });

  it("halves with every zoom level on both shapes", () => {
    expect(mapMetersPerPixel("globe", 10, 0, 10)).toBeCloseTo(
      152.874_056_570_352_5,
      9,
    );
    expect(mapMetersPerPixel("flat", 0, 10, 10)).toBeCloseTo(
      152.874_056_570_352_5,
      9,
    );
  });
});
