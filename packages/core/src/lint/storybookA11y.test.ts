// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  isExempt,
  storyIds,
  VARIANTS,
  variantUrl,
  violationLines,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/storybookA11y.mjs";

const INDEX = {
  v: 5,
  entries: {
    "a--one": { type: "story", id: "a--one" },
    "a--docs": { type: "docs", id: "a--docs" },
    "b--two": { type: "story", id: "b--two" },
  },
};

describe("storyIds", () => {
  it("lists the stories of the index and leaves its docs pages out", () => {
    expect(storyIds(INDEX)).toEqual(["a--one", "b--two"]);
  });

  it("fails on a file that is not a version 5 index, so a changed format is noticed", () => {
    expect(() => storyIds({ v: 4, stories: {} })).toThrow(/index/);
    expect(() => storyIds({ v: 5, entries: {} })).toThrow(/no stories/);
  });
});

describe("isExempt", () => {
  it("exempts a story only when its panel setting says it cannot decide or is off", () => {
    expect(isExempt({ a11y: { test: "todo" } })).toBe(true);
    expect(isExempt({ a11y: { test: "off" } })).toBe(true);
    expect(isExempt({ a11y: { test: "error" } })).toBe(false);
    expect(isExempt({})).toBe(false);
    expect(isExempt(undefined)).toBe(false);
  });
});

describe("variantUrl", () => {
  it("opens the story's frame with the variant's toolbar values", () => {
    const url = variantUrl("http://127.0.0.1:1", "a--one", VARIANTS[1]);
    expect(url).toBe(
      `http://127.0.0.1:1/iframe.html?id=a--one&viewMode=story&globals=${VARIANTS[1].globals}`,
    );
  });

  it("checks both themes at the default text size and the dark theme at 200 percent", () => {
    expect(VARIANTS.map((variant: { name: string }) => variant.name)).toEqual([
      "light",
      "dark",
      "dark 200%",
    ]);
  });
});

describe("violationLines", () => {
  it("names the story, the variant, the rule and each node", () => {
    const lines = violationLines("a--one", "dark", [
      {
        id: "image-alt",
        impact: "critical",
        nodes: [
          { target: ["img"], failureSummary: "Fix any of:\n  no alt" },
          { target: ["mapcairn-map", "button"], failureSummary: undefined },
        ],
      },
    ]);
    expect(lines).toEqual([
      "a--one [dark] image-alt (critical): img :: Fix any of: no alt",
      "a--one [dark] image-alt (critical): mapcairn-map button",
    ]);
  });
});
