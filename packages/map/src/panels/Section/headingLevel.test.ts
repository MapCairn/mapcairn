// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { nextHeadingLevel } from "./headingLevel";

describe("nextHeadingLevel", () => {
  it("goes one level down and stops at 6", () => {
    expect(nextHeadingLevel(3)).toBe(4);
    expect(nextHeadingLevel(5)).toBe(6);
    expect(nextHeadingLevel(6)).toBe(6);
  });
});
