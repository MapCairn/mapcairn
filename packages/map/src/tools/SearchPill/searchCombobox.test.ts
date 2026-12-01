// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { SearchResult } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { listedOptions, nextActiveIndex } from "./searchCombobox";

const CAPE_TOWN: SearchResult = {
  id: "ct",
  label: "Cape Town",
  centre: { lat: -33.9249, lng: 18.4241 },
};
const CAPRICORN: SearchResult = {
  id: "cp",
  label: "Capricorn",
  centre: { lat: -23.9, lng: 29.4 },
};

describe("listedOptions", () => {
  it("is the results of a submitted search, whatever suggestions there are", () => {
    const results = [CAPE_TOWN];

    expect(listedOptions({ status: "results", results }, [CAPRICORN])).toBe(
      results,
    );
  });

  it("is the suggestions while nothing has been submitted for the text", () => {
    const suggestions = [CAPRICORN];

    expect(listedOptions({ status: "idle" }, suggestions)).toBe(suggestions);
  });

  it.each([
    { status: "loading" },
    { status: "empty" },
    { status: "error", kind: "failed" },
  ] as const)(
    "is empty while the search is %o, so no old suggestion shows",
    (state) => {
      expect(listedOptions(state, [CAPRICORN])).toEqual([]);
    },
  );

  it("is the same empty list every time, so an active option is not reset by a new one", () => {
    expect(listedOptions({ status: "empty" }, [])).toBe(
      listedOptions({ status: "loading" }, [CAPE_TOWN]),
    );
  });
});

describe("nextActiveIndex", () => {
  it("ArrowDown starts at the first option and moves on", () => {
    expect(nextActiveIndex("ArrowDown", -1, 3)).toBe(0);
    expect(nextActiveIndex("ArrowDown", 0, 3)).toBe(1);
  });

  it("ArrowDown wraps from the last option to the first", () => {
    expect(nextActiveIndex("ArrowDown", 2, 3)).toBe(0);
  });

  it("ArrowUp starts at the last option and moves back", () => {
    expect(nextActiveIndex("ArrowUp", -1, 3)).toBe(2);
    expect(nextActiveIndex("ArrowUp", 2, 3)).toBe(1);
  });

  it("ArrowUp wraps from the first option to the last", () => {
    expect(nextActiveIndex("ArrowUp", 0, 3)).toBe(2);
  });

  it("stays on the only option of a list of one", () => {
    expect(nextActiveIndex("ArrowDown", 0, 1)).toBe(0);
    expect(nextActiveIndex("ArrowUp", 0, 1)).toBe(0);
  });
});
