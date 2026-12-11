// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { EN_GB_CATALOGUE } from "../messages/en-GB";
import { SHARED_TEXT_GROUPS } from "./sharedMessageText";

/** The keys of the catalogue that share a text with another key, grouped by text. */
function duplicateGroups(): string[][] {
  const byText = new Map<string, string[]>();
  for (const [key, text] of Object.entries(EN_GB_CATALOGUE)) {
    byText.set(text, [...(byText.get(text) ?? []), key]);
  }
  return [...byText.values()].filter((keys) => keys.length > 1);
}

const sorted = (keys: readonly string[]): string =>
  [...keys].sort().join(" + ");

describe("keys with identical English text", () => {
  it("are one key unless the group is declared with a reason", () => {
    const declared = new Set(SHARED_TEXT_GROUPS.map((g) => sorted(g.keys)));
    const undeclared = duplicateGroups()
      .map(sorted)
      .filter((group) => !declared.has(group));
    expect(
      undeclared,
      "share one key, or add the group to SHARED_TEXT_GROUPS with a reason",
    ).toEqual([]);
  });

  it("are declared only while they still share their text", () => {
    const actual = new Set(duplicateGroups().map(sorted));
    const stale = SHARED_TEXT_GROUPS.map((g) => sorted(g.keys)).filter(
      (group) => !actual.has(group),
    );
    expect(stale, "remove the group from SHARED_TEXT_GROUPS").toEqual([]);
  });

  it("are declared once, with a reason", () => {
    const keys = SHARED_TEXT_GROUPS.flatMap((g) => g.keys);
    expect(new Set(keys).size).toBe(keys.length);
    expect(SHARED_TEXT_GROUPS.every((g) => g.reason.length > 0)).toBe(true);
  });
});
