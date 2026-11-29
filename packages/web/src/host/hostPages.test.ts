// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.join(__dirname, "..");

/**
 * What the host's own pages may take from `@mapcairn/map` as a value: the
 * skeleton and the words it is given, which the host cannot draw itself, and
 * the function that defines the `<mapcairn-map>` element, which is how `/map`
 * draws the map. Types are always allowed. Everything else (the providers, the
 * parts and the hooks of the SDK's React interface) the host has its own of,
 * in `host/` and `parts/`, or does not need.
 */
const ALLOWED_VALUES = new Set([
  "chromeSkeletonHtml",
  "chromeSkeletonCopy",
  "defineMapCairnElement",
]);

/** The folders whose every source file is a host page or part of one. */
const HOST_FOLDERS = ["app", "product", "host", "parts", "webmcp"];

/**
 * The route modules of the host's pages, among files of the style guide, which
 * still draws the SDK's React interface until the design guide moves onto the
 * fixture page.
 */
const HOST_PAGES = [
  "routes/app.tsx",
  "routes/map.tsx",
  "routes/privacy.tsx",
  "routes/product.tsx",
];

/** Whether a file is source that ships, not a test or a stylesheet module. */
const isSource = (file: string): boolean =>
  /\.tsx?$/.test(file) && !/\.(test|spec|css)\.tsx?$/.test(file);

/** Every host page and part, as paths below `src`, found by folder. */
function hostPageFiles(): string[] {
  const inFolders = HOST_FOLDERS.flatMap((folder) =>
    readdirSync(path.join(SRC, folder), { recursive: true })
      .map(String)
      .filter(isSource)
      .map((file) => `${folder}/${file}`),
  );
  return [...inFolders, ...HOST_PAGES];
}

/** A way a file reaches `@mapcairn/map`, as `claims` finds it. */
const MAP_SPECIFIER = `["']@mapcairn/map["']`;

/**
 * What a file takes from `@mapcairn/map` that is not a type or an allowed
 * value: each named value, and every form that cannot be read name by name
 * (a namespace or default import, a side-effect import, a dynamic `import()`,
 * a re-export).
 */
function claimsOnMap(source: string): string[] {
  const claims: string[] = [];
  const named = new RegExp(
    String.raw`\b(import|export)\s+(type\s+)?\{([^}]*)\}\s*from\s*${MAP_SPECIFIER}`,
    "g",
  );
  for (const [, keyword, typeOnly, clause = ""] of source.matchAll(named)) {
    if (typeOnly !== undefined) {
      continue;
    }
    for (const part of clause.split(",")) {
      const name = part.trim();
      const bare = name.replace(/^type\s+/, "").split(/\s+/)[0] ?? "";
      if (
        bare !== "" &&
        !name.startsWith("type ") &&
        !ALLOWED_VALUES.has(bare)
      ) {
        claims.push(keyword === "export" ? `re-exports ${bare}` : bare);
      }
    }
  }
  const unreadable: ReadonlyArray<[string, RegExp]> = [
    [
      "a namespace import",
      new RegExp(
        String.raw`import\s+(?!type\b)\*\s+as\s+\w+\s+from\s*${MAP_SPECIFIER}`,
      ),
    ],
    [
      "a default import",
      new RegExp(
        String.raw`import\s+(?!type\b)\w+\s*(?:,\s*\{[^}]*\})?\s*from\s*${MAP_SPECIFIER}`,
      ),
    ],
    ["a side-effect import", new RegExp(String.raw`import\s*${MAP_SPECIFIER}`)],
    [
      "a dynamic import",
      new RegExp(String.raw`import\s*\(\s*${MAP_SPECIFIER}`),
    ],
    [
      "a re-export of everything",
      new RegExp(
        String.raw`export\s+\*(?:\s+as\s+\w+)?\s+from\s*${MAP_SPECIFIER}`,
      ),
    ],
  ];
  for (const [what, pattern] of unreadable) {
    if (pattern.test(source)) {
      claims.push(what);
    }
  }
  return claims;
}

describe("the host's own pages", () => {
  it("take nothing from @mapcairn/map but types and the skeleton", () => {
    const taken = hostPageFiles().flatMap((file) =>
      claimsOnMap(readFileSync(path.join(SRC, file), "utf8")).map(
        (claim) => `${file}: ${claim}`,
      ),
    );
    expect(taken).toEqual([]);
  });

  it("are found by folder, so a new file is checked without being listed", () => {
    const files = hostPageFiles();
    for (const expected of [
      "product/ProductPage.tsx",
      "product/CopyCodeButton.tsx",
      "product/InstallBlock.tsx",
      "parts/Icon/Icon.tsx",
      "parts/LiveRegions/LiveRegions.tsx",
      "host/HostProvider.tsx",
      "app/ErrorPage.tsx",
    ]) {
      expect(files).toContain(expected);
    }
    expect(files.every((file) => !/\.(test|css)\./.test(file))).toBe(true);
  });
});

describe("claimsOnMap", () => {
  it("allows types, the skeleton and its words, aliased or not", () => {
    const source = `import { type A, chromeSkeletonHtml as S, chromeSkeletonCopy } from "@mapcairn/map";\nimport type { B, C } from '@mapcairn/map';`;
    expect(claimsOnMap(source)).toEqual([]);
  });

  it("reports a value, aliased, over several lines", () => {
    expect(
      claimsOnMap(
        `import {\n  SkipLink as S,\n  Icon,\n} from "@mapcairn/map";`,
      ),
    ).toEqual(["SkipLink", "Icon"]);
  });

  it("reports a named re-export", () => {
    expect(claimsOnMap(`export { Button } from "@mapcairn/map";`)).toEqual([
      "re-exports Button",
    ]);
  });

  it.each([
    ["a namespace import", `import * as map from "@mapcairn/map";`],
    ["a default import", `import map from "@mapcairn/map";`],
    ["a side-effect import", `import "@mapcairn/map";`],
    ["a dynamic import", `const map = await import("@mapcairn/map");`],
    ["a re-export of everything", `export * from "@mapcairn/map";`],
  ])("reports %s", (what, source) => {
    expect(claimsOnMap(source)).toEqual([what]);
  });

  it("ignores other packages", () => {
    expect(
      claimsOnMap(
        `import { Icon } from "@mapcairn/core";\nimport x from "react";`,
      ),
    ).toEqual([]);
  });
});
