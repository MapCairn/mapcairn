// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { isMapKeyCrowded, placeMapKey } from "./mapKeyPlacement";

/**
 * A key under a search pill that ends at 108 and over a bottom row that starts
 * at 300: with no lift it has 300 - 12 - (108 + 12) = 168 px of room.
 */
function measurements(remPx: number, mapKeyMinimised: boolean) {
  return {
    mapKeyBottom: 220,
    bottomRowTop: 300,
    topStartBottom: 108,
    remPx,
    mapKeyMinimised,
  };
}

/** The placement with exactly `room` px, found by lifting the bottom row. */
function placementWith(room: number, remPx: number, minimised: boolean) {
  return placeMapKey(measurements(remPx, minimised), room - 168, null);
}

describe("the room the map key needs", () => {
  it("is the 48 px floor at the default text size, open or minimised", () => {
    for (const minimised of [false, true]) {
      expect(placementWith(168, 16, minimised)?.leastRoom).toBe(48);
      expect(isMapKeyCrowded(placementWith(48, 16, minimised))).toBe(false);
      expect(isMapKeyCrowded(placementWith(47, 16, minimised))).toBe(true);
    }
  });

  it("is the 48 px floor below the default text size", () => {
    expect(placementWith(168, 8, false)?.leastRoom).toBe(48);
    expect(isMapKeyCrowded(placementWith(48, 8, false))).toBe(false);
    expect(isMapKeyCrowded(placementWith(47, 8, false))).toBe(true);
  });

  it("keeps the minimised chip at the floor at 200% text", () => {
    expect(placementWith(168, 32, true)?.leastRoom).toBe(48);
    expect(isMapKeyCrowded(placementWith(48, 32, true))).toBe(false);
    expect(isMapKeyCrowded(placementWith(47, 32, true))).toBe(true);
  });

  it("adds one row of 2.5rem to the floor for the open key at 200% text", () => {
    // 48 + 2.5 * 32 = 128.
    expect(placementWith(168, 32, false)?.leastRoom).toBe(128);
    expect(isMapKeyCrowded(placementWith(168, 32, false))).toBe(false);
    expect(isMapKeyCrowded(placementWith(128, 32, false))).toBe(false);
    expect(isMapKeyCrowded(placementWith(127, 32, false))).toBe(true);
  });

  it("grows with the text size between the default and 200%", () => {
    // 48 + 2.5 * 24 = 108 at 150%.
    expect(placementWith(168, 24, false)?.leastRoom).toBe(108);
    expect(isMapKeyCrowded(placementWith(108, 24, false))).toBe(false);
    expect(isMapKeyCrowded(placementWith(107, 24, false))).toBe(true);
  });

  it("has no placement while the key has no size", () => {
    expect(
      placeMapKey({ ...measurements(16, false), mapKeyBottom: null }, 0, null),
    ).toBeNull();
    expect(isMapKeyCrowded(null)).toBe(false);
  });
});
