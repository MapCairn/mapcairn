// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { isMapKeyCrowded, placeMapKey } from "./mapKeyPlacement";

/**
 * A key under a search pill that ends at 108 and over a bottom row that starts
 * at 300: with no lift it has 300 - 12 - (108 + 12) = 168 px of room.
 */
function measurements(remPx: number, mapKeyMinimized: boolean) {
  return {
    mapKeyBottom: 220,
    bottomRowTop: 300,
    topStartBottom: 108,
    remPx,
    mapKeyMinimized,
    mapKeyRaise: 0,
  };
}

/** The placement with exactly `room` px, found by lifting the bottom row. */
function placementWith(room: number, remPx: number, minimized: boolean) {
  return placeMapKey(measurements(remPx, minimized), room - 168);
}

describe("the room the map key needs", () => {
  it("is the 48 px floor at the default text size, open or minimized", () => {
    for (const minimized of [false, true]) {
      expect(placementWith(168, 16, minimized)?.leastRoom).toBe(48);
      expect(isMapKeyCrowded(placementWith(48, 16, minimized))).toBe(false);
      expect(isMapKeyCrowded(placementWith(47, 16, minimized))).toBe(true);
    }
  });

  it("is the 48 px floor below the default text size", () => {
    expect(placementWith(168, 8, false)?.leastRoom).toBe(48);
    expect(isMapKeyCrowded(placementWith(48, 8, false))).toBe(false);
    expect(isMapKeyCrowded(placementWith(47, 8, false))).toBe(true);
  });

  it("keeps the minimized chip at the floor at 200% text", () => {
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

  it("holds the key to half the map above the bottom row, however much room there is", () => {
    // The bottom row starts at 300, so half is 150, under the 168 px of room.
    expect(placementWith(168, 16, false)?.height).toBe(150);
    expect(placementWith(168, 16, false)?.room).toBe(168);
  });

  it("gives the key all the room when the room is under that half", () => {
    expect(placementWith(100, 16, false)?.height).toBe(100);
  });

  it("never holds the open key below the least room it needs", () => {
    // At 200% text the least room is 128, over half of a 200 px map.
    const placement = placeMapKey(
      { ...measurements(32, false), bottomRowTop: 200, topStartBottom: 0 },
      0,
    );
    expect(placement?.height).toBe(128);
  });

  it("takes the share of the map above the raised row, and writes it before CSS adds the raise", () => {
    // A toolbar raises the row by 60, leaving 240 above it: half is 120. CSS
    // adds the raise (-60) to what is written, so 180 is written.
    const placement = placeMapKey(
      { ...measurements(16, false), topStartBottom: 0, mapKeyRaise: -60 },
      0,
    );
    expect(placement?.height).toBe(180);
  });

  it("has no placement while the key has no size", () => {
    expect(
      placeMapKey({ ...measurements(16, false), mapKeyBottom: null }, 0),
    ).toBeNull();
    expect(isMapKeyCrowded(null)).toBe(false);
  });
});
