// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  BUNDLE_CEILINGS,
  bundleHeadroomWarning,
  checkPackage,
  classifyFile,
  exportTargetsOf,
  gzippedBytes,
  moduleReferences,
  SIZE_CEILINGS,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/packCheck.mjs";
import {
  SDK_PACKAGES,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/sdkPackages.mjs";

/** A manifest as the SDK packages have it, with one stylesheet. */
function manifest(overrides: Record<string, unknown> = {}) {
  return {
    name: "@mapcairn/example",
    version: "0.0.0",
    license: "Apache-2.0",
    description: "An example package",
    repository: {
      type: "git",
      url: "git+https://github.com/MapCairn/mapcairn.git",
      directory: "packages/example",
    },
    homepage:
      "https://github.com/MapCairn/mapcairn/tree/main/packages/example#readme",
    bugs: { url: "https://github.com/MapCairn/mapcairn/issues" },
    keywords: ["mapcairn", "map"],
    private: true,
    publishConfig: { access: "public" },
    types: "./dist/index.d.ts",
    exports: {
      ".": {
        "@mapcairn/source": "./src/index.ts",
        types: "./dist/index.d.ts",
        default: "./dist/index.js",
      },
      "./styles.css": {
        types: "./dist/styles.css.d.ts",
        default: "./dist/styles.css",
      },
    },
    files: ["dist", "!dist/.built", "NOTICE"],
    ...overrides,
  };
}

const GOOD_FILES = [
  "LICENSE",
  "NOTICE",
  "README.md",
  "package.json",
  "dist/index.js",
  "dist/index.js.map",
  "dist/index.d.ts",
  "dist/styles.css",
  "dist/styles.css.d.ts",
];

/** A listing as `npm pack --dry-run --json` prints it. */
function listing(files: readonly string[], size = 1000) {
  return {
    size,
    unpackedSize: size * 4,
    files: files.map((file) => ({ path: file, size: 10, mode: 420 })),
  };
}

/** The address the example manifest's source maps point at. */
const SOURCE_PREFIX =
  "https://raw.githubusercontent.com/MapCairn/mapcairn/v0.0.0/packages/example/";

/** A source map the build could have written for `dist/index.js`. */
function sourceMap(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    version: 3,
    file: "index.js",
    names: [],
    sourceRoot: SOURCE_PREFIX,
    sources: ["src/index.ts"],
    mappings: "AAAA",
    ...overrides,
  });
}

function problems(
  files: readonly string[],
  overrides: Record<string, unknown> = {},
  size = 1000,
  maps: Record<string, string> = { "dist/index.js.map": sourceMap() },
  sourceExists: (source: string) => boolean = () => true,
) {
  return checkPackage({
    manifest: manifest(overrides),
    listing: listing(files, size),
    ceiling: 5000,
    readFile: (file: string) => maps[file],
    sourceExists,
  }) as string[];
}

describe("the language packs in a tarball", () => {
  const languageExport = {
    "./languages/af": {
      "@mapcairn/source": "./src/languages/af.ts",
      types: "./dist/languages-af.d.ts",
      default: "./dist/languages-af.js",
    },
  };
  const languageFiles = [
    ...GOOD_FILES,
    "dist/languages-af.js",
    "dist/languages-af.js.map",
    "dist/languages-af.d.ts",
  ];
  /** A tarball with the Afrikaans pack, its scripts being `scripts` by path. */
  const packed = (scripts: Record<string, string>) =>
    problems(
      languageFiles,
      { exports: { ...manifest().exports, ...languageExport } },
      1000,
      {
        "dist/index.js.map": sourceMap(),
        "dist/languages-af.js.map": sourceMap({ file: "languages-af.js" }),
        ...scripts,
      },
    );

  it("passes a pack that imports nothing, with no other file naming it", () => {
    expect(
      packed({
        "dist/languages-af.js": "const AFRIKAANS = {};\nexport { AFRIKAANS };",
        "dist/index.js": 'export * from "./messages/en-GB.js";',
      }),
    ).toEqual([]);
  });

  it("does not mistake the word import inside a message for an import", () => {
    expect(
      packed({
        "dist/languages-af.js":
          'export const A = {\n\t"x": "import a file (import)",\n\t"y": "export from here"\n};',
      }),
    ).toEqual([]);
  });

  it.each([
    ["a static import", 'import { x } from "./other.js";\nexport const A = x;'],
    ["a side-effect import", 'import "./other.js";\nexport const A = {};'],
    [
      "an import over several lines",
      'import {\n  x,\n  y,\n} from "./other.js";\nexport const A = x;',
    ],
    ["a default import", 'import x from "./other.js";\nexport const A = x;'],
    [
      "a namespace import",
      'import * as x from "./other.js";\nexport const A = x;',
    ],
    ["a re-export", 'export * from "@mapcairn/core";'],
    ["a named re-export", 'export { x } from "./other.js";'],
    [
      "a re-export over several lines",
      'export {\n  x,\n  y as z,\n}\nfrom "./other.js";',
    ],
    ["a namespace re-export", 'export * as x from "./other.js";'],
    ["a dynamic import", 'export const A = () => import("./other.js");'],
    ["a minified import", 'import{x}from"./o.js";export const A=x;'],
    [
      "a minified side-effect import",
      'const a={};import"./o.js";export{a as A};',
    ],
    [
      "a minified re-export",
      'const a={};export{a as A};export{x}from"./o.js";',
    ],
  ])(
    "names a pack with %s, which a page loading it alone could not run",
    (_, script) => {
      const found = packed({ "dist/languages-af.js": script });
      expect(found).toHaveLength(1);
      expect(found[0]).toContain("dist/languages-af.js");
      expect(found[0]).toContain("imports nothing");
    },
  );

  it("passes a pack whose exports and type imports are not a way to another module", () => {
    expect(
      moduleReferences(
        'import type { SdkMessageKey } from "../messages/languagePack";\nexport const A = {};\nexport { A as B };',
      ),
    ).toEqual([]);
    expect(
      moduleReferences(
        'import type {\n  A,\n  B,\n} from "../x";\nexport const C = { "k": "export { x } from y; import z from w" };',
      ),
    ).toEqual([]);
  });

  it("names a file that imports a pack, because it would then bring a language every page that loads it", () => {
    const found = packed({
      "dist/languages-af.js": "export const AFRIKAANS = {};",
      "dist/index.js": 'export { AFRIKAANS } from "./languages-af.js";',
    });
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("dist/index.js");
    expect(found[0]).toContain("languages-af.js");
  });
});

describe("the size and the copies of a language pack", () => {
  const files = [
    ...GOOD_FILES,
    "dist/languages-af.js",
    "dist/languages-af.d.ts",
  ];
  const exportsOf = {
    ...manifest().exports,
    "./languages/af": {
      "@mapcairn/source": "./src/languages/af.ts",
      types: "./dist/languages-af.d.ts",
      default: "./dist/languages-af.js",
    },
  };
  /** The checks of a tarball whose pack is `pack`, with `copyOf` naming core's file when it is the umbrella's. */
  const checked = (
    pack: string,
    copyOf?: (file: string) => string | undefined,
  ) =>
    checkPackage({
      manifest: manifest({ exports: exportsOf }),
      listing: listing(files, 1000),
      ceiling: 5000,
      readFile: (file: string) =>
        ({
          "dist/index.js.map": sourceMap(),
          "dist/languages-af.js": pack,
        })[file],
      sourceExists: () => true,
      copyOf,
    }) as string[];

  it("fails a pack over the size one language may have, so a pack cannot grow into a download of its own", () => {
    const words = Array.from({ length: 6000 }, (_, i) => `w${i * 7919}`);
    const found = checked(
      `export const A = ${JSON.stringify(words.join(" "))};`,
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("dist/languages-af.js");
    expect(found[0]).toContain("gzipped");
  });

  it("passes a pack that is under it", () => {
    expect(checked("export const A = {};")).toEqual([]);
  });

  it("passes the umbrella's copy of a pack that is the same as core's, bar the comment naming its source", () => {
    expect(
      checked(
        "// ../core/dist/languages-af.js\nexport const A = {};",
        () => "// src/languages/af.ts\nexport const A = {};",
      ),
    ).toEqual([]);
  });

  it("fails the umbrella's copy of a pack that differs from core's", () => {
    const found = checked(
      "// ../core/dist/languages-af.js\nexport const A = { a: 1 };",
      () => "// src/languages/af.ts\nexport const A = { a: 2 };",
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("dist/languages-af.js");
    expect(found[0]).toContain("core");
  });

  it("fails a copy of a pack that core does not ship", () => {
    const found = checked("export const A = {};", () => undefined);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("core");
  });
});

describe("a package that holds React", () => {
  /** What the packed `dist/index.js` says, beside the usual map. */
  const withScript = (script: string, overrides = {}) =>
    problems(GOOD_FILES, overrides, 1000, {
      "dist/index.js.map": sourceMap(),
      "dist/index.js": script,
    });

  it("passes a script that has no React in it", () => {
    expect(withScript('import { LitElement } from "lit";export {};')).toEqual(
      [],
    );
  });

  it("names a packed script that imports React", () => {
    const found = withScript('import { useState } from "react";export {};');
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("dist/index.js");
    expect(found[0]).toContain("react");
  });

  it("names a packed script that bundles a copy of React", () => {
    const found = withScript('const a=Symbol.for("react.element");');
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("a bundled copy of React");
  });

  it("names a packed declaration that imports React or references its types", () => {
    const declarations = (text: string) =>
      problems(GOOD_FILES, {}, 1000, {
        "dist/index.js.map": sourceMap(),
        "dist/index.d.ts": text,
      });
    const imported = declarations('import type { ReactNode } from "react";');
    expect(imported).toHaveLength(1);
    expect(imported[0]).toContain("dist/index.d.ts");
    expect(imported[0]).toContain("react");
    const referenced = declarations('/// <reference types="react" />\n');
    expect(referenced).toHaveLength(1);
    expect(referenced[0]).toContain("dist/index.d.ts");
    expect(declarations('import type { Lit } from "lit";')).toEqual([]);
  });

  it("says a packed script that cannot be parsed could not be read, without a stack trace", () => {
    const found = withScript("export const = ;");
    expect(found).toEqual(["dist/index.js: could not be read as a script"]);
  });

  it("names a packed manifest that lists React as a dependency or a peer", () => {
    const found = problems(GOOD_FILES, {
      dependencies: { react: "^19.0.0" },
      peerDependencies: { "react-dom": "^19.0.0" },
    });
    expect(found.join("\n")).toContain("dependencies: react");
    expect(found.join("\n")).toContain("peerDependencies: react-dom");
  });
});

describe("classifyFile", () => {
  it.each([
    "package.json",
    "README.md",
    "LICENSE",
    "NOTICE",
    "dist/index.js",
    "dist/index.js.map",
    "dist/index.d.ts",
    "dist/contracts.d.ts",
    "dist/styles.css",
    "dist/styles.css.d.ts",
    "dist/chrome/Attribution/Attribution.styles.js",
  ])("accepts %s", (file) => {
    expect(classifyFile(file)).toBeUndefined();
  });

  it.each([
    ["dist/.built", "dotfile"],
    [".env", "dotfile"],
    ["dist/.env.local", "dotfile"],
    ["dist/sub/.hidden.js", "dotfile"],
    [".npmrc", "dotfile"],
    ["src/index.ts", "outside"],
    ["src/index.test.ts", "outside"],
    ["CHANGELOG.md", "outside"],
    ["tsconfig.json", "outside"],
    ["vite.config.ts", "outside"],
    ["api/index.api.md", "outside"],
    ["dist/index.test.js", "test"],
    ["dist/index.test.d.ts", "test"],
    ["dist/index.spec.js", "test"],
    ["dist/index.snap.html", "test"],
    ["dist/__snapshots__/index.js", "snapshot"],
    ["dist/data.json", "extension"],
    ["dist/places.geojson", "extension"],
    ["dist/tiles.pmtiles", "extension"],
    ["dist/logo.png", "extension"],
    ["dist/font.woff2", "extension"],
    ["dist/index.ts", "extension"],
    ["dist/page.html", "extension"],
    ["dist/index.d.ts.map", "extension"],
    ["dist/README.md", "extension"],
  ])("rejects %s (%s)", (file, reason) => {
    expect(classifyFile(file)).toContain(reason);
  });
});

describe("exportTargetsOf", () => {
  it("lists every file an export or the types field names, except the source condition", () => {
    expect(exportTargetsOf(manifest())).toEqual([
      "dist/index.d.ts",
      "dist/index.js",
      "dist/styles.css.d.ts",
      "dist/styles.css",
    ]);
  });

  it("reads a plain string export", () => {
    expect(exportTargetsOf({ exports: { "./a": "./dist/a.js" } })).toEqual([
      "dist/a.js",
    ]);
  });
});

describe("the token file of the theme package", () => {
  const themeManifest = () =>
    manifest({
      name: "@mapcairn/theme",
      repository: {
        type: "git",
        url: "git+https://github.com/MapCairn/mapcairn.git",
        directory: "packages/theme",
      },
      exports: {
        ...manifest().exports,
        "./tokens.json": "./tokens.json",
      },
      files: ["dist", "!dist/.built", "NOTICE", "tokens.json"],
    });
  const check = (files: readonly string[], overrides = {}) =>
    checkPackage({
      manifest: { ...themeManifest(), ...overrides },
      listing: listing(files, 1000),
      ceiling: 5000,
      readFile: (file: string) =>
        ({
          "dist/index.js.map": sourceMap({
            sourceRoot: SOURCE_PREFIX.replace("example", "theme"),
          }),
        })[file],
      sourceExists: () => true,
    }) as string[];

  it("passes a tarball that holds tokens.json, listed in files and exported", () => {
    expect(check([...GOOD_FILES, "tokens.json"])).toEqual([]);
  });

  it("fails a tarball that lacks it, and says how to make it", () => {
    const found = check(GOOD_FILES);
    expect(found.join("\n")).toContain("tokens.json: missing from the tarball");
    expect(found.join("\n")).toContain("pnpm run tokens:update");
  });

  it("fails a manifest whose files list leaves it out", () => {
    const found = check([...GOOD_FILES, "tokens.json"], {
      files: ["dist", "!dist/.built", "NOTICE"],
    });
    expect(found.join("\n")).toContain("files: must be");
  });

  it("allows the file in no other package", () => {
    expect(problems([...GOOD_FILES, "tokens.json"]).join("\n")).toContain(
      "tokens.json: outside the allowed set",
    );
  });
});

describe("checkPackage", () => {
  it("passes a package that ships its dist, its manifest, a README and a LICENSE", () => {
    expect(problems(GOOD_FILES)).toEqual([]);
  });

  it("names each file outside the allowed set", () => {
    const found = problems([...GOOD_FILES, "src/index.ts", "dist/.built"]);
    expect(found).toHaveLength(2);
    expect(found.join("\n")).toContain("src/index.ts");
    expect(found.join("\n")).toContain("dist/.built");
  });

  it("fails when an export target is not in the tarball, but not for the source condition", () => {
    const files = GOOD_FILES.filter((file) => file !== "dist/index.d.ts");
    const found = problems(files);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("dist/index.d.ts");
  });

  it("fails when the package is over its size ceiling", () => {
    expect(problems(GOOD_FILES, {}, 5001).join("\n")).toMatch(/size/);
    expect(problems(GOOD_FILES, {}, 5000)).toEqual([]);
  });

  it("fails on a `files` list that adds anything beside dist or drops the stamp exclusion", () => {
    expect(
      problems(GOOD_FILES, { files: ["dist", "!dist/.built", "src"] }).join(
        "\n",
      ),
    ).toMatch(/files/);
    expect(problems(GOOD_FILES, { files: ["dist"] }).join("\n")).toMatch(
      /files/,
    );
    expect(problems(GOOD_FILES, { files: undefined }).join("\n")).toMatch(
      /files/,
    );
  });

  it("fails when publishConfig is not public access", () => {
    expect(
      problems(GOOD_FILES, { publishConfig: undefined }).join("\n"),
    ).toMatch(/publishConfig/);
    expect(
      problems(GOOD_FILES, { publishConfig: { access: "restricted" } }).join(
        "\n",
      ),
    ).toMatch(/publishConfig/);
  });

  it("fails on a main field, which the packages do not have", () => {
    expect(
      problems(GOOD_FILES, { main: "./dist/index.js" }).join("\n"),
    ).toMatch(/main/);
  });

  it("does not mind that the package is private, since packing one is allowed", () => {
    expect(problems(GOOD_FILES, { private: true })).toEqual([]);
  });
});

describe("the files every tarball needs", () => {
  it.each(["LICENSE", "NOTICE", "README.md", "package.json"])(
    "fails without %s",
    (missing) => {
      const found = problems(GOOD_FILES.filter((file) => file !== missing));
      expect(found.join("\n")).toContain(missing);
    },
  );
});

describe("the licence", () => {
  it.each([undefined, "MIT", "GPL-3.0-or-later", ""])(
    "fails when it is %j",
    (license) => {
      expect(problems(GOOD_FILES, { license }).join("\n")).toMatch(/license/);
    },
  );
});

describe("the metadata the npm page shows", () => {
  const repository = (overrides: Record<string, unknown>) => ({
    repository: {
      type: "git",
      url: "git+https://github.com/MapCairn/mapcairn.git",
      directory: "packages/example",
      ...overrides,
    },
  });

  it("accepts the manifest as the packages have it", () => {
    expect(problems(GOOD_FILES)).toEqual([]);
  });

  it.each([
    ["no repository", { repository: undefined }, /repository/],
    [
      "a repository written as a string",
      { repository: "github:MapCairn/mapcairn" },
      /repository/,
    ],
    [
      "another repository url",
      repository({ url: "git+https://github.com/other/mapcairn.git" }),
      /repository\.url/,
    ],
    [
      "a url in another capitalisation",
      repository({ url: "git+https://github.com/mapcairn/mapcairn.git" }),
      /repository\.url/,
    ],
    [
      "a url without git+",
      repository({ url: "https://github.com/MapCairn/mapcairn.git" }),
      /repository\.url/,
    ],
    [
      "no directory",
      repository({ directory: undefined }),
      /repository\.directory/,
    ],
    [
      "another directory",
      repository({ directory: "packages/core" }),
      /repository\.directory/,
    ],
    ["no homepage", { homepage: undefined }, /homepage/],
    ["no bugs url", { bugs: undefined }, /bugs/],
    [
      "another bugs url",
      { bugs: { url: "https://example.org/issues" } },
      /bugs/,
    ],
    ["no description", { description: undefined }, /description/],
    ["a blank description", { description: "  " }, /description/],
    ["no keywords", { keywords: undefined }, /keywords/],
    ["empty keywords", { keywords: [] }, /keywords/],
    ["a keyword that is not text", { keywords: ["map", 3] }, /keywords/],
  ])("fails on %s", (_label, overrides, pattern) => {
    expect(problems(GOOD_FILES, overrides).join("\n")).toMatch(pattern);
  });
});

describe("source maps", () => {
  const map = (overrides: Record<string, unknown>) => ({
    "dist/index.js.map": sourceMap(overrides),
  });

  it("accepts paths inside the package's src under the repository's address at its version's tag", () => {
    expect(problems(GOOD_FILES, {}, 1000, map({}))).toEqual([]);
  });

  it.each([
    ["a non-empty sourcesContent", { sourcesContent: ["export {};"] }],
    ["a sourcesContent of text", { sourcesContent: ["a", "b"] }],
  ])(
    "fails on %s, since the tarball carries no source text",
    (_name, overrides) => {
      const found = problems(GOOD_FILES, {}, 1000, map(overrides));
      expect(found.join("\n")).toContain("sourcesContent");
    },
  );

  it("accepts an empty or null sourcesContent", () => {
    expect(
      problems(GOOD_FILES, {}, 1000, map({ sourcesContent: [null] })),
    ).toEqual([]);
    expect(problems(GOOD_FILES, {}, 1000, map({ sourcesContent: [] }))).toEqual(
      [],
    );
  });

  it.each([
    ["no mappings", { mappings: undefined }],
    ["empty mappings", { mappings: "" }],
  ])("fails on %s", (_name, overrides) => {
    expect(problems(GOOD_FILES, {}, 1000, map(overrides)).join("\n")).toContain(
      "no mappings",
    );
  });

  it.each([
    ["another version's tag", SOURCE_PREFIX.replace("v0.0.0", "v0.0.1")],
    ["no sourceRoot", undefined],
    ["a path on one machine", "/home/ci/work/"],
  ])(
    "fails on %s as the sourceRoot, naming the one it needs",
    (_name, root) => {
      expect(
        problems(GOOD_FILES, {}, 1000, map({ sourceRoot: root })).join("\n"),
      ).toContain(SOURCE_PREFIX);
    },
  );

  it.each([
    ["an absolute source", { sources: ["/home/ci/work/src/index.ts"] }],
    ["a Windows source", { sources: ["C:\\work\\src\\index.ts"] }],
    ["a URL source", { sources: ["https://example.com/src/index.ts"] }],
    ["a source outside src", { sources: ["package.json"] }],
    ["a source above the package", { sources: ["../../etc/passwd"] }],
    ["a source in node_modules", { sources: ["src/../node_modules/x/a.js"] }],
    ["a source that is not text", { sources: [7] }],
  ])("fails on %s", (_name, overrides) => {
    const found = problems(GOOD_FILES, {}, 1000, map(overrides));
    expect(found.length).toBeGreaterThan(0);
    expect(found.join("\n")).toContain("dist/index.js.map");
  });

  it("fails on a map that is not JSON, or has no sources", () => {
    expect(
      problems(GOOD_FILES, {}, 1000, { "dist/index.js.map": "{" }).join("\n"),
    ).toContain("dist/index.js.map");
    expect(
      problems(GOOD_FILES, {}, 1000, map({ sources: undefined })).join("\n"),
    ).toContain("dist/index.js.map");
  });

  it("fails when a source is not a file in the package's src", () => {
    const found = problems(GOOD_FILES, {}, 1000, map({}), () => false);
    expect(found.join("\n")).toContain("src/index.ts");
  });
});

describe("files the build did not make", () => {
  it("lets an entry point and the bundler's helper module have no map, and a styles map have no sources", () => {
    expect(
      problems(
        [
          ...GOOD_FILES.filter((file) => file !== "dist/index.js.map"),
          "dist/_virtual/_rolldown/runtime.js",
          "dist/a.styles.js",
          "dist/a.styles.js.map",
        ],
        {},
        1000,
        { "dist/a.styles.js.map": sourceMap({ sources: [] }) },
      ),
    ).toEqual([]);
  });

  it("lets the module of an inlined package, written under dist/vendor, have no map, because it is another project's built file", () => {
    expect(
      problems(
        [...GOOD_FILES, "dist/vendor/@scope/pkg/dist/run-abc.esm.js"],
        { mapcairn: { inline: ["@scope/pkg"] } },
        1000,
        { "dist/index.js.map": sourceMap() },
      ),
    ).toEqual([]);
  });

  it.each([
    [
      "a package the manifest does not list to inline",
      { mapcairn: { inline: ["@scope/other"] } },
    ],
    ["a manifest that lists none", {}],
  ])(
    "fails a file under dist/vendor that belongs to %s",
    (_case, overrides) => {
      const found = problems(
        [...GOOD_FILES, "dist/vendor/@scope/pkg/dist/run-abc.esm.js"],
        overrides,
      );
      expect(found.join("\n")).toContain(
        "dist/vendor/@scope/pkg/dist/run-abc.esm.js: not the module of a package listed in mapcairn.inline",
      );
    },
  );

  it("does not take a package whose name only starts like an inlined one", () => {
    const found = problems(
      [...GOOD_FILES, "dist/vendor/@scope/pkg-evil/run.js"],
      { mapcairn: { inline: ["@scope/pkg"] } },
    );
    expect(found.join("\n")).toContain("dist/vendor/@scope/pkg-evil/run.js");
  });

  it("lets a module compiled from a stylesheet-only .css.ts file have no map when it holds nothing but the empty-css comment, because there is nothing to map", () => {
    const files = [...GOOD_FILES, "dist/styles.styles.js"];
    expect(
      problems(files, {}, 1000, {
        "dist/index.js.map": sourceMap(),
        "dist/styles.styles.js":
          "/* empty css                             */\n",
      }),
    ).toEqual([]);
  });

  it("still fails a styles module with code in it, an ordinary script and a missing file when they have no map", () => {
    const withCode = problems([...GOOD_FILES, "dist/a.styles.js"], {}, 1000, {
      "dist/index.js.map": sourceMap(),
      "dist/a.styles.js": '/* empty css */\nvar x = "_abc";\n',
    });
    expect(withCode.join("\n")).toContain("dist/a.styles.js: no source map");
    const ordinary = problems([...GOOD_FILES, "dist/secret.js"], {}, 1000, {
      "dist/index.js.map": sourceMap(),
      "dist/secret.js": "/* empty css */",
    });
    expect(ordinary.join("\n")).toContain("dist/secret.js: no source map");
    for (const [name, text] of [
      ["before", 'var x = "_abc";\n/* empty css */\n'],
      ["samelinebefore", "var y = 1; /* empty css */\n"],
      ["sameline", "/* empty css */ var z = 2;\n"],
      ["notcomment", "// empty css\n"],
    ]) {
      const file = `dist/${name}.styles.js`;
      const found = problems([...GOOD_FILES, file], {}, 1000, {
        "dist/index.js.map": sourceMap(),
        [file]: text,
      });
      expect(found.join("\n"), name).toContain(`${file}: no source map`);
    }
    const unreadable = problems([...GOOD_FILES, "dist/b.styles.js"]);
    expect(unreadable.join("\n")).toContain("dist/b.styles.js: no source map");
  });

  it("does not let an ordinary map have no sources", () => {
    expect(
      problems(GOOD_FILES, {}, 1000, {
        "dist/index.js.map": sourceMap({ sources: [] }),
      }).join("\n"),
    ).toContain("no sources");
  });

  it("fails on a script with no source map, such as a stray dist/secret.js", () => {
    const found = problems([...GOOD_FILES, "dist/secret.js"]);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("dist/secret.js");
  });

  it("fails on a script whose map names a source that does not exist", () => {
    const found = problems(
      [...GOOD_FILES, "dist/secret.js", "dist/secret.js.map"],
      {},
      1000,
      {
        "dist/index.js.map": sourceMap(),
        "dist/secret.js.map": sourceMap({
          sources: [`${SOURCE_PREFIX}src/secret.ts`],
        }),
      },
      (source) => source !== "src/secret.ts",
    );
    expect(found.join("\n")).toContain("src/secret.ts");
  });

  it("fails on a source map with no script, a declaration or a stylesheet no export names", () => {
    expect(
      problems([...GOOD_FILES, "dist/orphan.js.map"]).join("\n"),
    ).toContain("dist/orphan.js.map");
    expect(problems([...GOOD_FILES, "dist/extra.d.ts"]).join("\n")).toContain(
      "dist/extra.d.ts",
    );
    expect(problems([...GOOD_FILES, "dist/extra.css"]).join("\n")).toContain(
      "dist/extra.css",
    );
  });
});

describe("SIZE_CEILINGS", () => {
  it("has one for each SDK package", () => {
    expect(Object.keys(SIZE_CEILINGS).sort()).toEqual([...SDK_PACKAGES].sort());
    for (const ceiling of Object.values(SIZE_CEILINGS)) {
      expect(ceiling).toBeGreaterThan(0);
    }
  });

  it("keeps each package's ceiling within 1% of its packed size, rounded up to the next 1,000", () => {
    // The packed sizes measured when the ceilings were set (bytes of the
    // `.tgz`); a ceiling above the rounded 1% mark has crept up.
    const measured = {
      core: 473_789,
      theme: 62_679,
      map: 441_903,
      "adapter-maplibre": 65_083,
    };
    for (const [name, size] of Object.entries(measured)) {
      const ceiling = SIZE_CEILINGS[name];
      expect(ceiling % 1000).toBe(0);
      expect(ceiling).toBeGreaterThanOrEqual(size);
      expect(ceiling).toBeLessThanOrEqual(
        Math.ceil((size * 1.01) / 1000) * 1000,
      );
    }
  });
});

/** A manifest as the umbrella has it: a bundle, a notices file, and the files they need. */
function bundleManifest(overrides: Record<string, unknown> = {}) {
  return manifest({
    name: "@mapcairn/sdk",
    repository: {
      type: "git",
      url: "git+https://github.com/MapCairn/mapcairn.git",
      directory: "packages/sdk",
    },
    mapcairn: {
      bundle: {
        main: "browser",
        entries: ["browser"],
        embed: {
          "src/browser/engineWorkerSource.ts":
            "maplibre-gl/dist/maplibre-gl-worker.mjs",
        },
      },
    },
    exports: {
      ".": {
        "@mapcairn/source": "./src/index.ts",
        types: "./dist/index.d.ts",
        default: "./dist/index.js",
      },
      "./browser": {
        "@mapcairn/source": "./src/browser/index.ts",
        types: "./dist/browser.d.ts",
        default: "./dist/browser.js",
      },
      "./browser/styles.css": {
        types: "./dist/browser.css.d.ts",
        default: "./dist/browser.css",
      },
    },
    files: ["dist", "!dist/.built", "NOTICE", "THIRD-PARTY-NOTICES.md"],
    ...overrides,
  });
}

const BUNDLE_FILES = [
  "LICENSE",
  "NOTICE",
  "README.md",
  "package.json",
  "THIRD-PARTY-NOTICES.md",
  "dist/index.js",
  "dist/index.js.map",
  "dist/index.d.ts",
  "dist/browser.js",
  "dist/browser.d.ts",
  "dist/browser.css",
  "dist/browser.css.d.ts",
  "dist/browser-worker-AbC123.js",
  "dist/browser-engine-AbC123.js",
  "dist/browser-rolldown-runtime-AbC123.js",
];

/** The source map of `dist/index.js` for the bundle manifest, whose package is the umbrella. */
function umbrellaSourceMap(): string {
  return sourceMap({ sourceRoot: SOURCE_PREFIX.replace("example", "sdk") });
}

function bundleProblems(
  files: readonly string[] = BUNDLE_FILES,
  options: {
    manifestOverrides?: Record<string, unknown>;
    size?: number;
    bundleCeiling?: number;
    contents?: Record<string, string>;
  } = {},
) {
  const contents = options.contents ?? {};
  return checkPackage({
    manifest: bundleManifest(options.manifestOverrides),
    listing: listing(files, options.size ?? 1000),
    ceiling: 5000,
    bundleCeiling: options.bundleCeiling ?? 5000,
    readFile: (file: string) => {
      if (!files.includes(file)) {
        return undefined;
      }
      return file === "dist/index.js.map"
        ? umbrellaSourceMap()
        : (contents[file] ?? "x");
    },
    sourceExists: () => true,
  }) as string[];
}

describe("a package that names declaration blocks", () => {
  const manifestOverrides = {
    mapcairn: {
      declarationBlocks: { browser: "src/browser/element/global.ts" },
      bundle: { main: "browser", entries: ["browser"], embed: {} },
    },
  };

  it("passes when the packed declarations carry the block", () => {
    expect(
      bundleProblems(BUNDLE_FILES, {
        manifestOverrides,
        contents: {
          "dist/browser.d.ts": "export { }\n\ndeclare global {\n}\n",
        },
      }),
    ).toEqual([]);
  });

  it("fails when the declaration file is not in the tarball at all", () => {
    expect(
      bundleProblems(
        BUNDLE_FILES.filter((file) => file !== "dist/browser.d.ts"),
        { manifestOverrides },
      ).join("\n"),
    ).toContain(
      "dist/browser.d.ts: the manifest names a declaration block for it, but the tarball has no such file",
    );
  });

  it("fails when the block was lost, naming the file and the fix", () => {
    expect(
      bundleProblems(BUNDLE_FILES, {
        manifestOverrides,
        contents: { "dist/browser.d.ts": "export { }\n" },
      }),
    ).toEqual([
      expect.stringContaining(
        "dist/browser.d.ts: the manifest names a declaration block",
      ),
    ]);
  });
});

describe("a package that copies icons", () => {
  const files = [...GOOD_FILES, "THIRD-PARTY-NOTICES.md"];
  const copying = {
    mapcairn: { icons: { from: "@phosphor-icons/core", names: ["check"] } },
    files: ["dist", "!dist/.built", "NOTICE", "THIRD-PARTY-NOTICES.md"],
  };

  it("passes with its notices file, listed in `files`", () => {
    expect(problems(files, copying)).toEqual([]);
  });

  it("fails without the notices, saying which build writes them", () => {
    expect(problems(GOOD_FILES, copying)).toEqual([
      "THIRD-PARTY-NOTICES.md: missing from the tarball (the build writes it: run pnpm run build:sdk)",
    ]);
  });
});

describe("a package that builds a bundle", () => {
  it("passes with its notices, its bundle files and no source map for them", () => {
    expect(bundleProblems()).toEqual([]);
  });

  it("must ship the notices file, and lists it in `files`", () => {
    expect(
      bundleProblems(
        BUNDLE_FILES.filter((f) => f !== "THIRD-PARTY-NOTICES.md"),
      ),
    ).toEqual([
      "THIRD-PARTY-NOTICES.md: missing from the tarball (the bundle build writes it: run pnpm run build:sdk)",
    ]);
    expect(
      bundleProblems(BUNDLE_FILES, {
        manifestOverrides: { files: ["dist", "!dist/.built"] },
      }).join("\n"),
    ).toContain("files: must be");
  });

  it("allows the notices file in no other package", () => {
    expect(
      problems([...GOOD_FILES, "THIRD-PARTY-NOTICES.md"]).join("\n"),
    ).toContain("THIRD-PARTY-NOTICES.md: outside the allowed set");
  });

  it("still needs a source map for a script that is not part of the bundle", () => {
    expect(
      bundleProblems([...BUNDLE_FILES, "dist/stray.js"]).join("\n"),
    ).toContain("dist/stray.js: no source map");
    expect(
      bundleProblems([...BUNDLE_FILES, "dist/browserish.js"]).join("\n"),
    ).toContain("dist/browserish.js: no source map");
  });

  it("measures the bundle's files apart from the rest, in gzipped bytes", () => {
    const big = "a".repeat(200_000);
    const noisy = Array.from({ length: 4000 }, (_, i) => `${i * 7919}`).join(
      ",",
    );
    const result = bundleProblems(BUNDLE_FILES, {
      bundleCeiling: 100,
      contents: { "dist/browser.js": noisy, "dist/browser.css": big },
    });
    expect(result.join("\n")).toMatch(
      /bundle: \d+ bytes gzipped is over the ceiling of 100/,
    );
  });
});

describe("BUNDLE_CEILINGS", () => {
  it("names only packages that build a bundle", () => {
    expect(Object.keys(BUNDLE_CEILINGS)).toEqual(["sdk"]);
    expect(BUNDLE_CEILINGS.sdk).toBeGreaterThan(SIZE_CEILINGS.sdk);
  });
});

describe("bundleHeadroomWarning", () => {
  it("says nothing while there is room, at the edge of it, or over the ceiling (which fails instead)", () => {
    expect(bundleHeadroomWarning(752_000, 800_000)).toBeUndefined();
    expect(bundleHeadroomWarning(776_000, 800_000)).toBeUndefined();
    expect(bundleHeadroomWarning(800_001, 800_000)).toBeUndefined();
    expect(bundleHeadroomWarning(100, 0)).toBeUndefined();
  });

  it("warns, naming the size, the ceiling and what to do, once less than 3% is left", () => {
    const warning = bundleHeadroomWarning(776_001, 800_000);
    expect(warning).toContain("776001");
    expect(warning).toContain("less than 3% of the ceiling of 800000");
    expect(warning).toContain("raise the ceiling with the reason");
  });

  it("is passed on by checkPackage without failing it", () => {
    const measured = gzippedBytes(
      BUNDLE_FILES.filter((file) => /dist\/browser|NOTICES/.test(file)),
      () => "x",
    );
    const warnings: string[] = [];
    const found = checkPackage({
      manifest: bundleManifest(),
      listing: listing(BUNDLE_FILES, 1000),
      ceiling: 5000,
      bundleCeiling: measured + 1,
      readFile: (file: string) =>
        file === "dist/index.js.map" ? umbrellaSourceMap() : "x",
      sourceExists: () => true,
      warnings,
    });
    expect(found).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("less than 3%");
  });
});

describe("gzippedBytes", () => {
  it("is the length of each file gzipped alone, added up", () => {
    // A thousand letters gzip to 29 bytes, and an empty file to 20, whatever the machine.
    expect(gzippedBytes(["a"], () => "a".repeat(1000))).toBe(29);
    expect(gzippedBytes(["a"], () => "")).toBe(20);
    expect(gzippedBytes(["a"], () => undefined)).toBe(20);
    expect(
      gzippedBytes(["a", "b"], (file: string) => (file === "a" ? "x" : "yy")),
    ).toBe(gzipSync("x").length + gzipSync("yy").length);
    expect(gzippedBytes([], () => "x")).toBe(0);
  });
});

describe("the two ceilings of a bundle package, one byte either side", () => {
  const contents: Record<string, string> = {};
  for (const [index, file] of BUNDLE_FILES.entries()) {
    contents[file] = `${index}`.repeat(50 + index);
  }
  contents["dist/index.js.map"] = sourceMap();
  const inBundle = (file: string) =>
    file === "THIRD-PARTY-NOTICES.md" || /^dist\/browser[-.]/.test(file);
  const weight = (files: readonly string[]) =>
    files.reduce(
      (total, file) => total + gzipSync(contents[file] ?? "").length,
      0,
    );
  const bundleBytes = weight(BUNDLE_FILES.filter(inBundle));
  const restBytes = weight(BUNDLE_FILES.filter((file) => !inBundle(file)));
  /** Whether the tarball passes both ceilings, the package's being `ceiling` and the bundle's `bundleCeiling`. */
  const passes = (ceiling: number, bundleCeiling: number) =>
    checkPackage({
      manifest: bundleManifest(),
      listing: listing(BUNDLE_FILES, 1),
      ceiling,
      bundleCeiling,
      readFile: (file: string) => contents[file],
      sourceExists: () => true,
    }).filter((line: string) => /^(size|bundle):/.test(line)).length === 0;

  it("holds the bundle to its own ceiling", () => {
    expect(passes(restBytes, bundleBytes)).toBe(true);
    expect(passes(restBytes, bundleBytes - 1)).toBe(false);
    expect(passes(restBytes, bundleBytes + 1)).toBe(true);
  });

  it("holds the rest of the files to the package's ceiling, gzipped and without the bundle, whatever the tarball weighs", () => {
    expect(passes(restBytes, bundleBytes)).toBe(true);
    expect(passes(restBytes - 1, bundleBytes)).toBe(false);
    expect(passes(restBytes + 1, bundleBytes)).toBe(true);
  });

  it("counts the notices file and every bundle file in the bundle", () => {
    const withoutNotices = weight(
      BUNDLE_FILES.filter(
        (file) => inBundle(file) && file !== "THIRD-PARTY-NOTICES.md",
      ),
    );
    expect(withoutNotices).toBeLessThan(bundleBytes);
    expect(passes(restBytes, withoutNotices)).toBe(false);
  });
});

describe("a source map of a bundle", () => {
  it("is a problem, even one that names only files in the package's src", () => {
    const result = bundleProblems([...BUNDLE_FILES, "dist/browser.js.map"], {
      contents: { "dist/browser.js.map": sourceMap() },
    });
    expect(result.join("\n")).toContain(
      "dist/browser.js.map: a source map of the bundle",
    );
    expect(
      bundleProblems([...BUNDLE_FILES, "dist/browser-engine-AbC123.js.map"], {
        contents: { "dist/browser-engine-AbC123.js.map": sourceMap() },
      }).join("\n"),
    ).toContain("a source map of the bundle");
  });

  it("is still read as any package's source map when the package builds no bundle", () => {
    expect(problems([...GOOD_FILES]).join("\n")).not.toContain(
      "a source map of the bundle",
    );
  });
});
