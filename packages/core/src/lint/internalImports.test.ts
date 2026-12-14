// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fencedBlocks, mapcairnImports } from "./markdownSupport";
import { isInternalExport, type ReadReport } from "./publicApiReports";

/**
 * Keeps what an outside developer reads and copies on the public surface. The
 * API reports tag a name `@internal` when the SDK exports it only for its own
 * packages, with no promise to an app. A file an adopter copies from this
 * repository (the example apps and the host adapters `extending.md` points
 * to), a code sample in a guide and a code sample in a README must import only
 * names the reports do not tag `@internal`: the published typings still carry
 * such names, so the consumer check cannot notice one.
 *
 * It reads static `import ... from` and `export ... from` statements of a
 * `@mapcairn` package (`mapcairnImports` in `markdownSupport.ts` lists the
 * forms). A default or namespace import, or `export *`, takes names the test
 * cannot list, so it fails too. A dynamic `import()` and a side-effect import
 * are not read, and neither is a fence indented inside a list item. It reads
 * hand-written files only: the folders below that a build writes (and git
 * ignores) are left out, so the test gives the same answer on CI and after a
 * local build.
 */

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Reads a file of the repository from the committed API reports' folder layout. */
const read: ReadReport = (file) => {
  const full = path.join(REPO, file);
  return existsSync(full) ? readFileSync(full, "utf8") : undefined;
};

/** The source files of the example apps, which an adopter copies from. */
const EXAMPLES = "examples";
/** The host adapters that `extending.md` tells an adopter to read and copy. */
const COPYABLE_ADAPTERS = "packages/web/src/adapters";
/** The documentation site's guides, whose code samples an adopter pastes. */
const GUIDES = "sites/docs/docs";
/** The README files, whose code samples an adopter pastes. */
const READMES = [
  "README.md",
  ...["adapter-maplibre", "core", "map", "sdk", "theme"].map(
    (name) => `packages/${name}/README.md`,
  ),
];
/**
 * What a build writes into the tree and git ignores: the generated API pages,
 * the release notes (whose Before blocks show the code of an older release),
 * other generated pages, and the copies of the packages' files that the browser
 * and Blazor examples serve.
 */
const GENERATED_PATH =
  /^(?:sites\/docs\/docs\/(?:api|changelog|generated)\/|examples\/browser\/mapcairn\/|examples\/blazor\/.*\/wwwroot\/mapcairn\/)/;

/** The extensions of the files whose imports are read. */
const SOURCE_FILE = /\.(?:ts|tsx|mts|cts|mjs|cjs|js|jsx)$/;
/** The code fence languages of a document whose imports are read. */
const SAMPLE_LANGUAGES = [
  "ts",
  "tsx",
  "typescript",
  "js",
  "jsx",
  "javascript",
] as const;
/** A package file that is data or a stylesheet, which exports no name an `@internal` tag could cover. */
const DATA_FILE = /\.(?:json|css)$/;
/** Folders that hold installed or built files, not source. */
const GENERATED_FOLDERS = new Set(["node_modules", "dist", "bin", "obj"]);

/** Every file under `folder` (from the repository root) that `keep` accepts, as repository paths. */
function filesUnder(folder: string, keep: (file: string) => boolean): string[] {
  const full = path.join(REPO, folder);
  if (!existsSync(full)) {
    return [];
  }
  return readdirSync(full, { withFileTypes: true }).flatMap((entry) => {
    const relative = path.posix.join(folder, entry.name);
    if (entry.isDirectory()) {
      return GENERATED_FOLDERS.has(entry.name)
        ? []
        : filesUnder(relative, keep);
    }
    return keep(relative) && !GENERATED_PATH.test(relative) ? [relative] : [];
  });
}

/**
 * What a source text imports from an `@mapcairn` entry point that a copied file
 * may not: each name the reports tag `@internal`, and each default, namespace
 * or star import, which takes names this test cannot list. As `name from
 * specifier`.
 */
function internalImportsOf(source: string, reader: ReadReport): string[] {
  return mapcairnImports(source)
    .filter(({ specifier }) => !DATA_FILE.test(specifier))
    .filter(
      ({ specifier, imported }) =>
        imported === "*" || isInternalExport(reader, specifier, imported),
    )
    .map(({ specifier, imported }) =>
      imported === "*"
        ? `a default, namespace or star import from ${specifier}`
        : `${imported} from ${specifier}`,
    );
}

describe("internalImportsOf", () => {
  const report = ["// @internal", "export function hidden(): void;"].join("\n");
  const reader: ReadReport = () => report;

  it("names each @internal import, whether it is a type, renamed or a re-export", () => {
    expect(
      internalImportsOf(
        [
          'import { type hidden as h, shown } from "@mapcairn/core";',
          "export { hidden } from '@mapcairn/core'",
        ].join("\n"),
        reader,
      ),
    ).toEqual(["hidden from @mapcairn/core", "hidden from @mapcairn/core"]);
  });

  it("fails a default, a namespace, a mixed default and named, and a star import, whatever they name", () => {
    for (const statement of [
      'import * as sdk from "@mapcairn/core";',
      'import def from "@mapcairn/core";',
      'import def, { shown } from "@mapcairn/core";',
      'export * from "@mapcairn/core";',
    ]) {
      expect(internalImportsOf(statement, reader), statement).toEqual([
        "a default, namespace or star import from @mapcairn/core",
      ]);
    }
  });

  it("ignores a data file or a stylesheet of a package, which has no export to tag", () => {
    expect(
      internalImportsOf(
        'import tokens from "@mapcairn/theme/tokens.json";',
        reader,
      ),
    ).toEqual([]);
  });

  it("ignores a package that is not MapCairn's and a name the report does not tag", () => {
    expect(
      internalImportsOf('import { hidden } from "other-package";', reader),
    ).toEqual([]);
    expect(
      internalImportsOf(
        'import { hidden } from "@mapcairn/nowhere";',
        () => undefined,
      ),
    ).toEqual([]);
  });
});

describe("the folders a build writes", () => {
  it("are left out of what is read, and hand-written neighbours are not", () => {
    for (const generated of [
      "sites/docs/docs/api/core/x.md",
      "sites/docs/docs/changelog/0.5.0.md",
      "sites/docs/docs/generated/architecture.md",
      "examples/browser/mapcairn/browser.js",
      "examples/blazor/MapCairnBlazor/wwwroot/mapcairn/browser.js",
    ]) {
      expect(GENERATED_PATH.test(generated), generated).toBe(true);
    }
    for (const written of [
      "sites/docs/docs/guides/extending.md",
      "examples/browser/main.js",
      "examples/embed/src/main.tsx",
    ]) {
      expect(GENERATED_PATH.test(written), written).toBe(false);
    }
  });
});

describe("what an outside developer copies", () => {
  /** The problems of each file under `folder` that `keep` accepts, read as source. */
  function sourceProblems(
    folder: string,
    keep: (file: string) => boolean,
  ): string[] {
    return filesUnder(folder, keep).flatMap((file) =>
      internalImportsOf(readFileSync(path.join(REPO, file), "utf8"), read).map(
        (name) => `${file}: ${name}`,
      ),
    );
  }

  /** The problems of the code samples in each of the given Markdown files. */
  function sampleProblems(files: readonly string[]): string[] {
    return files.flatMap((file) => {
      const markdown = readFileSync(path.join(REPO, file), "utf8");
      return SAMPLE_LANGUAGES.flatMap((language) =>
        fencedBlocks(markdown, language).flatMap((block) =>
          internalImportsOf(block, read).map((name) => `${file}: ${name}`),
        ),
      );
    });
  }

  it("is not imported from an example app as an @internal name", () => {
    expect(sourceProblems(EXAMPLES, (file) => SOURCE_FILE.test(file))).toEqual(
      [],
    );
  });

  it("is not imported from a host adapter an adopter copies as an @internal name", () => {
    expect(
      sourceProblems(
        COPYABLE_ADAPTERS,
        (file) => SOURCE_FILE.test(file) && !/\.test\.[cm]?[jt]sx?$/.test(file),
      ),
    ).toEqual([]);
  });

  it("is not imported from a guide's code sample as an @internal name", () => {
    expect(
      sampleProblems(filesUnder(GUIDES, (file) => file.endsWith(".md"))),
    ).toEqual([]);
  });

  it("is not imported from a README's code sample as an @internal name", () => {
    expect(sampleProblems(READMES)).toEqual([]);
  });
});
