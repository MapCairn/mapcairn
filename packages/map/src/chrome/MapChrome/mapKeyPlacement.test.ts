// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { isMapKeyCrowded, placeMapKey } from "./mapKeyPlacement";

/** A key whose slot is 100 px tall, with a 300 px bottom row top and the pill ending at 108. */
function measurements(remPx: number) {
  return {
    mapKeyBottom: 220,
    bottomRowTop: 300,
    topStartBottom: 108,
    remPx,
  };
}

describe("the map key's least room", () => {
  it("keeps the key where its header and one row fit at the default text size", () => {
    // 300 - 12 - (108 + 12) = 168 px of room, over 5.25rem = 84 px.
    const placement = placeMapKey(measurements(16), 0, null);
    expect(placement?.room).toBe(168);
    expect(isMapKeyCrowded(placement)).toBe(false);
  });

  it("gives the key way where the same room is too small for a header and a row at 200% text", () => {
    // The room is the same 168 px, but 5.25rem is now 168 px and one px more is needed.
    const placement = placeMapKey(measurements(32), -1, null);
    expect(placement?.room).toBe(167);
    expect(isMapKeyCrowded(placement)).toBe(true);
  });

  it("still gives way below the chip's own height at a small text size", () => {
    const placement = placeMapKey(measurements(8), -130, null);
    expect(placement?.room).toBe(38);
    expect(isMapKeyCrowded(placement)).toBe(true);
  });
});
