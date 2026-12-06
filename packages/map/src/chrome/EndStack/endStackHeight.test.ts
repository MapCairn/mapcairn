// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { endStackMinHeightForZoom } from "./endStackHeight";

describe("endStackMinHeightForZoom", () => {
  it("is room for the main control, two zoom controls, the gap between the groups and the hairlines", () => {
    expect(endStackMinHeightForZoom(false)).toBe(3 * 48 + 12 + 5);
  });

  it("counts the tools shown", () => {
    const one = endStackMinHeightForZoom(false);
    expect(endStackMinHeightForZoom(false, 1)).toBe(one);
    // Each tool is one 48 px control and one hairline.
    expect(endStackMinHeightForZoom(false, 2) - one).toBe(49);
    // With no tool there is no group, so no gap and no hairlines of its own.
    expect(endStackMinHeightForZoom(false, 0)).toBe(2 * 48 + 3);
  });

  it("needs more room while the compass shows", () => {
    expect(endStackMinHeightForZoom(true, 1)).toBe(
      endStackMinHeightForZoom(false, 1) + 48 + 12,
    );
  });
});
