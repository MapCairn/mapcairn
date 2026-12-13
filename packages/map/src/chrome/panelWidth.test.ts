// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { panelWidth } from "./panelWidth";

describe("panelWidth", () => {
  it("is 11.25 steps of the xl space token, 360 px at the default size", () => {
    expect(panelWidth).toMatch(/^calc\(.+ \* 11\.25\)$/);
  });
});
