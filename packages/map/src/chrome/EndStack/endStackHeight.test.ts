// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { endStackMinHeightForZoom } from "./endStackHeight";

describe("endStackMinHeightForZoom", () => {
  it("is room for four main controls, two zoom controls, the gap between the groups and the hairlines", () => {
    expect(endStackMinHeightForZoom(false)).toBe(6 * 48 + 12 + 8);
  });

  it("counts the tools shown", () => {
    const four = endStackMinHeightForZoom(false);
    expect(endStackMinHeightForZoom(false, false, false, 4)).toBe(four);
    // Each tool is one 48 px control and one hairline.
    expect(four - endStackMinHeightForZoom(false, false, false, 3)).toBe(49);
    expect(four - endStackMinHeightForZoom(false, false, false, 1)).toBe(147);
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
