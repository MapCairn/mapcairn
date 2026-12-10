// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  SDK_PACKAGES,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/sdkPackages.mjs";
import {
  sourcePathOf,
  sourcePrefixOf,
  withSourceRoot,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/sourceMapUrl.mjs";

const REPO = path.resolve(import.meta.dirname, "../../../..");

const MANIFEST = {
  version: "1.2.3",
  repository: {
    url: "git+https://github.com/MapCairn/mapcairn.git",
    directory: "packages/map",
  },
};

describe("sourcePrefixOf", () => {
  it("names the package's folder at its version's tag", () => {
    expect(sourcePrefixOf(MANIFEST)).toBe(
      "https://raw.githubusercontent.com/MapCairn/mapcairn/v1.2.3/packages/map/",
    );
  });

  it("reads a plain https address with no .git ending", () => {
    expect(
      sourcePrefixOf({
        ...MANIFEST,
        repository: { ...MANIFEST.repository, url: "https://github.com/a/b" },
      }),
    ).toContain("/a/b/v1.2.3/");
  });

  it("refuses a repository that is not on GitHub", () => {
    expect(() =>
      sourcePrefixOf({
        ...MANIFEST,
        repository: { ...MANIFEST.repository, url: "https://example.com/a/b" },
      }),
    ).toThrow(/not a GitHub address/);
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["not a string", 7],
  ])("refuses a repository.directory that is %s", (_case, directory) => {
    expect(() =>
      sourcePrefixOf({
        ...MANIFEST,
        repository: { url: MANIFEST.repository.url, directory },
      }),
    ).toThrow(/repository\.directory/);
  });
});

describe("sourcePathOf", () => {
  it("turns a path relative to the map into one inside the package", () => {
    const folder = path.join(path.sep, "work", "packages", "map");
    const mapPath = path.join(folder, "dist", "ui", "a.js.map");
    expect(sourcePathOf(folder, mapPath, "../../src/ui/a.ts")).toBe(
      "src/ui/a.ts",
    );
  });
});

describe("withSourceRoot", () => {
  it("sets the sourceRoot and keeps the rest of the map", () => {
    const map = JSON.parse(
      withSourceRoot('{"version":3,"sources":["a"],"mappings":"AAAA"}', "r/"),
    );
    expect(map).toEqual({
      version: 3,
      sources: ["a"],
      mappings: "AAAA",
      sourceRoot: "r/",
    });
  });
});

/** Every `.js.map` under a folder. */
function mapsUnder(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      return mapsUnder(file);
    }
    return file.endsWith(".js.map") ? [file] : [];
  });
}

describe("the built source maps", () => {
  it.each([...SDK_PACKAGES] as string[])(
    "of %s carry no source text and point at files that exist in the repository",
    (name: string) => {
      const folder = path.join("packages", name);
      const dist = path.join(REPO, folder, "dist");
      const manifest = JSON.parse(
        readFileSync(path.join(REPO, folder, "package.json"), "utf8"),
      );
      const prefix = sourcePrefixOf(manifest);
      for (const file of mapsUnder(dist)) {
        const map = JSON.parse(readFileSync(file, "utf8"));
        expect(map.sourcesContent, file).toBeUndefined();
        expect(map.mappings, file).toEqual(expect.any(String));
        expect(map.sourceRoot, file).toBe(prefix);
        for (const source of map.sources) {
          expect(
            existsSync(path.join(REPO, folder, source)),
            `${file}: ${source}`,
          ).toBe(true);
        }
      }
    },
  );
});
