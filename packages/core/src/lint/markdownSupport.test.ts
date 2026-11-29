// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { fencedBlocks, headingAnchors } from "./markdownSupport";

describe("headingAnchors", () => {
  it("gives each heading the anchor GitHub gives it", () => {
    expect(
      headingAnchors("# A title\n\n## Theme the SDK (with `colours`)\n"),
    ).toEqual(["a-title", "theme-the-sdk-with-colours"]);
  });

  it("keeps an underscore and a hyphen, and drops other punctuation", () => {
    expect(headingAnchors("## snake_case - and: more!")).toEqual([
      "snake_case---and-more",
    ]);
  });

  it("ignores a comment line inside a fenced code block", () => {
    expect(
      headingAnchors("## Real\n\n```bash\n# not a heading\n```\n"),
    ).toEqual(["real"]);
  });

  it("ignores a hash that is not followed by a space", () => {
    expect(headingAnchors("#tag\n####### seven")).toEqual([]);
  });
});

describe("fencedBlocks", () => {
  const text =
    "```tsx\none\n```\n\n```tsx check\ntwo\n```\n\n```ts\nthree\n```\n";

  it("reads a block whether or not its fence line carries marker words", () => {
    expect(fencedBlocks(text, "tsx")).toEqual(["one\n", "two\n"]);
  });

  it("does not read a longer language name as the one asked for", () => {
    expect(fencedBlocks("```tsxx\nno\n```\n", "tsx")).toEqual([]);
  });
});
