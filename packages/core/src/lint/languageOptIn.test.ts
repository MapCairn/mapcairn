// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

/**
 * A language is opt-in: a page that imports `@mapcairn/core` alone gets no
 * language pack, one that imports a pack gets that pack and no other, and two
 * get two. The test bundles an entry the way an app's production build does and
 * reads which pack files reached the chunks. It runs over every file in
 * `src/languages`, so a new language is covered with no edit.
 */

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LANGUAGES = path.join(SRC, "languages");
const PACKS = readdirSync(LANGUAGES).filter((file) => file.endsWith(".ts"));
const CORE_ENTRY = path.join(SRC, "index.ts");
const SECOND = 1000;
const BUILD_TIMEOUT = 60 * SECOND;

const scratch = mkdtempSync(path.join(tmpdir(), "mapcairn-language-"));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

interface Chunk {
  readonly type: string;
  readonly moduleIds?: readonly string[];
}

/** The pack files, by name, in the modules of a production build of `source`. */
async function packsBuiltFrom(source: string): Promise<string[]> {
  const entry = path.join(scratch, "entry.ts");
  writeFileSync(entry, source);
  const { build } = await import("vite");
  const result = await build({
    root: scratch,
    logLevel: "silent",
    configFile: false,
    build: { write: false, minify: false, rolldownOptions: { input: entry } },
  });
  const outputs = Array.isArray(result) ? result : [result];
  const ids = outputs
    .flatMap((output) =>
      "output" in output ? (output.output as readonly Chunk[]) : [],
    )
    .flatMap((chunk) =>
      chunk.type === "chunk" ? (chunk.moduleIds ?? []) : [],
    );
  return PACKS.filter((pack) =>
    ids.some((id) => id.startsWith(path.join(LANGUAGES, pack))),
  );
}

/** Imports all of core and uses it, so every export it has stays in the build. */
const coreImport = `import * as core from ${JSON.stringify(CORE_ENTRY)};\nconsole.log(core);\n`;

/** Imports a pack and uses it, so a build that drops unused code keeps it. */
const importOf = (pack: string, index = 0): string =>
  `import * as pack${index} from ${JSON.stringify(path.join(LANGUAGES, pack))};\nconsole.log(pack${index});\n`;

describe("a page's language packs", () => {
  it(
    "hold none until it imports one, whatever it imports of core",
    async () => {
      expect(await packsBuiltFrom(coreImport)).toEqual([]);
    },
    BUILD_TIMEOUT,
  );

  it.each(PACKS)(
    "are exactly %s when it is the one imported",
    async (pack) => {
      expect(await packsBuiltFrom(importOf(pack))).toEqual([pack]);
    },
    BUILD_TIMEOUT,
  );

  it(
    "are exactly the ones imported, with core in the same page",
    async () => {
      const imported = PACKS.slice(0, 2);
      expect(
        await packsBuiltFrom(
          `${coreImport}${imported.map((pack, index) => importOf(pack, index)).join("")}`,
        ),
      ).toEqual(imported);
    },
    BUILD_TIMEOUT,
  );
});
