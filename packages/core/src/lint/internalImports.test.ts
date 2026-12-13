// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fencedBlocks, namedImports } from "./markdownSupport";
import { isInternalExport, type ReadReport } from "./publicApiReports";

/**
 * Keeps what an outside developer reads and copies on the public surface. The
 * API reports tag a name `@internal` when the SDK exports it only for its own
 * packages, with no promise to an app. A file an adopter copies from this
 * repository (the example apps and the host adapters `extending.md` points
 * to) and a code sample in a guide must import only names the reports do not
 * tag `@internal`: the published typings still carry such names, so the
 * consumer check cannot notice one.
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
/**
 * The release notes the build copies into the guides' folder. Their Before
 * blocks show the code of an older release, so they are history, not a sample.
 */
const RELEASE_NOTES = "sites/docs/docs/changelog/";

/** The extensions of the files whose imports are read. */
const SOURCE_FILE = /\.(?:ts|tsx|mjs|js)$/;
/** The code fence languages of a guide whose imports are read. */
const SAMPLE_LANGUAGES = ["ts", "tsx", "js"] as const;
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
    return keep(relative) ? [relative] : [];
  });
}

/** The `@internal` names that a source text imports from an `@mapcairn` entry point, as `name from specifier`. */
function internalImportsOf(source: string, reader: ReadReport): string[] {
  return namedImports(source)
    .filter(({ specifier }) => specifier.startsWith("@mapcairn/"))
    .filter(({ specifier, imported }) =>
      isInternalExport(reader, specifier, imported),
    )
    .map(({ specifier, imported }) => `${imported} from ${specifier}`);
}

describe("internalImportsOf", () => {
  const report = ["// @internal", "export function hidden(): void;"].join("\n");
  const reader: ReadReport = () => report;

  it("names each @internal import, whether or not it is a type or renamed", () => {
    expect(
      internalImportsOf(
        'import { type hidden as h, shown } from "@mapcairn/core";',
        reader,
      ),
    ).toEqual(["hidden from @mapcairn/core"]);
  });

  it("ignores a package that is not MapCairn's and an import it cannot resolve", () => {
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

describe("what an outside developer copies", () => {
  it("is not imported from an example app as an @internal name", () => {
    const found = filesUnder(EXAMPLES, (file) =>
      SOURCE_FILE.test(file),
    ).flatMap((file) =>
      internalImportsOf(readFileSync(path.join(REPO, file), "utf8"), read).map(
        (name) => `${file}: ${name}`,
      ),
    );
    expect(found).toEqual([]);
  });

  it("is not imported from a host adapter an adopter copies as an @internal name", () => {
    const found = filesUnder(
      COPYABLE_ADAPTERS,
      (file) => SOURCE_FILE.test(file) && !/\.test\.tsx?$/.test(file),
    ).flatMap((file) =>
      internalImportsOf(readFileSync(path.join(REPO, file), "utf8"), read).map(
        (name) => `${file}: ${name}`,
      ),
    );
    expect(found).toEqual([]);
  });

  it("is not imported from a guide's code sample as an @internal name", () => {
    const found = filesUnder(
      GUIDES,
      (file) => file.endsWith(".md") && !file.startsWith(RELEASE_NOTES),
    ).flatMap((file) => {
      const markdown = readFileSync(path.join(REPO, file), "utf8");
      return SAMPLE_LANGUAGES.flatMap((language) =>
        fencedBlocks(markdown, language).flatMap((block) =>
          internalImportsOf(block, read).map((name) => `${file}: ${name}`),
        ),
      );
    });
    expect(found).toEqual([]);
  });
});
