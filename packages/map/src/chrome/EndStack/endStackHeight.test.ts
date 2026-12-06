// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { endStackMinHeightForZoom } from "./endStackHeight";

describe("endStackMinHeightForZoom", () => {
  it("is room for three main controls, two zoom controls, the gap between the groups and the hairlines", () => {
    expect(endStackMinHeightForZoom(false)).toBe(5 * 48 + 12 + 7);
  });

  it("counts the tools shown", () => {
    const three = endStackMinHeightForZoom(false);
    expect(endStackMinHeightForZoom(false, false, false, 3)).toBe(three);
    // Each tool is one 48 px control and one hairline.
    expect(three - endStackMinHeightForZoom(false, false, false, 2)).toBe(49);
    expect(three - endStackMinHeightForZoom(false, false, false, 1)).toBe(98);
    // With no tool there is no group, so no gap and no hairlines of its own.
    expect(endStackMinHeightForZoom(false, false, false, 0)).toBe(2 * 48 + 3);
    // Directions or Draw alone make the group exist.
    expect(endStackMinHeightForZoom(false, true, false, 0)).toBe(
      endStackMinHeightForZoom(false, false, false, 1),
    );
  });

  it("needs one more control of room for each of Directions and Draw shapes", () => {
    const plain = endStackMinHeightForZoom(false);
    expect(endStackMinHeightForZoom(false, true)).toBe(plain + 49);
    expect(endStackMinHeightForZoom(false, false, true)).toBe(plain + 49);
    expect(endStackMinHeightForZoom(false, true, true)).toBe(plain + 2 * 49);
  });

  it("needs more room while the compass shows", () => {
    expect(endStackMinHeightForZoom(true, true, true, 1)).toBe(
      endStackMinHeightForZoom(false, false, false, 3) + 48 + 12,
    );
  });
});
