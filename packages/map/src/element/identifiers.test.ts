// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { chromeIdsOf, nextIdentifierPrefix } from "./identifiers";

describe("chromeIdsOf", () => {
  it("gives one chrome four distinct ids", () => {
    expect(new Set(Object.values(chromeIdsOf("mc1abc-_r_0_"))).size).toBe(4);
  });

  it("gives two chromes on a page ids that share none", () => {
    const first = chromeIdsOf(`${nextIdentifierPrefix()}_r_0_`);
    const second = chromeIdsOf(`${nextIdentifierPrefix()}_r_0_`);

    const all = [...Object.values(first), ...Object.values(second)];
    expect(new Set(all).size).toBe(all.length);
  });

  it("gives the same ids for the same base, so they stay put as the chrome draws again", () => {
    expect(chromeIdsOf("mc1abc-_r_0_")).toEqual(chromeIdsOf("mc1abc-_r_0_"));
  });

  it("starts every id with the base, so every id in a map carries that map's prefix", () => {
    for (const id of Object.values(chromeIdsOf("mc1abc-_r_0_"))) {
      expect(id.startsWith("mc1abc-_r_0_-")).toBe(true);
    }
  });
});

describe("nextIdentifierPrefix", () => {
  it("is different each time", () => {
    expect(nextIdentifierPrefix()).not.toBe(nextIdentifierPrefix());
  });
});
