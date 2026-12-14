// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  fencedBlocks,
  headingAnchors,
  mapcairnImports,
} from "./markdownSupport";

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

describe("mapcairnImports", () => {
  /** The `name from specifier` pairs of a source text, in order. */
  function pairs(source: string): string[] {
    return mapcairnImports(source).map(
      ({ imported, specifier }) => `${imported} from ${specifier}`,
    );
  }

  it("reads named imports with either quote, with or without a semicolon, and across lines", () => {
    expect(
      pairs(
        [
          'import { a, type B as C } from "@mapcairn/core"',
          "import {",
          "  d,",
          "} from '@mapcairn/map';",
          'import type { E } from "@mapcairn/sdk/browser";',
        ].join("\n"),
      ),
    ).toEqual([
      "a from @mapcairn/core",
      "B from @mapcairn/core",
      "d from @mapcairn/map",
      "E from @mapcairn/sdk/browser",
    ]);
  });

  it("reads a re-export from a MapCairn package like an import", () => {
    expect(
      pairs(
        "export { a as b } from \"@mapcairn/core\";\nexport type { C } from '@mapcairn/theme';",
      ),
    ).toEqual(["a from @mapcairn/core", "C from @mapcairn/theme"]);
  });

  it("returns a default, a namespace and a star re-export as the name *, so a check cannot skip them", () => {
    expect(
      pairs(
        [
          'import * as sdk from "@mapcairn/sdk";',
          'import def from "@mapcairn/core";',
          'import type Other from "@mapcairn/map";',
          'export * from "@mapcairn/theme";',
          'export * as ns from "@mapcairn/theme";',
        ].join("\n"),
      ),
    ).toEqual([
      "* from @mapcairn/sdk",
      "* from @mapcairn/core",
      "* from @mapcairn/map",
      "* from @mapcairn/theme",
      "* from @mapcairn/theme",
    ]);
  });

  it("reads a default beside named imports as the default and each name", () => {
    expect(pairs('import def, { a, b } from "@mapcairn/core";')).toEqual([
      "* from @mapcairn/core",
      "a from @mapcairn/core",
      "b from @mapcairn/core",
    ]);
  });

  it("ignores another package, a side-effect import, a dynamic import and code before an import with no semicolon", () => {
    expect(
      pairs(
        [
          'import { a } from "other";',
          'import "@mapcairn/theme/tokens.css";',
          'const x = await import("@mapcairn/core");',
          "export const y = 1",
          'import { z } from "@mapcairn/core"',
        ].join("\n"),
      ),
    ).toEqual(["z from @mapcairn/core"]);
  });
});
