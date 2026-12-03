// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { chromeIdsOf } from "./chromeIds";
import { createIdFactory } from "./idFactory";

describe("chromeIdsOf", () => {
  it("gives one chrome four distinct ids", () => {
    const base = createIdFactory().next("chrome");
    expect(new Set(Object.values(chromeIdsOf(base))).size).toBe(4);
  });

  it("gives two maps' chromes ids that share none", () => {
    const first = chromeIdsOf(createIdFactory().next("chrome"));
    const second = chromeIdsOf(createIdFactory().next("chrome"));

    const all = [...Object.values(first), ...Object.values(second)];
    expect(new Set(all).size).toBe(all.length);
  });

  it("gives the same ids for the same base, so they stay put as the chrome draws again", () => {
    const base = createIdFactory().next("chrome");
    expect(chromeIdsOf(base)).toEqual(chromeIdsOf(base));
  });

  it("starts every id with the base, so every id in a map carries that map's prefix", () => {
    const factory = createIdFactory();
    for (const id of Object.values(chromeIdsOf(factory.next("chrome")))) {
      expect(id.startsWith(factory.prefix)).toBe(true);
    }
  });
});
