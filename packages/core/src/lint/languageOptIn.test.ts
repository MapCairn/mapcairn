// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

/**
 * A language is opt-in: a page that imports an SDK entry point alone gets no
 * language pack, one that also imports a pack gets that pack and no other, and
 * two get two. The test bundles an entry the way an app's production build
 * does, from the source of every SDK entry point (so a pack reached through
 * any of them shows), and reads which modules reached the output. It runs over
 * every file in `src/languages`, so a new language is covered with no edit.
 */

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);
const LANGUAGES = path.join(REPO, "packages/core/src/languages");
const PACKS = readdirSync(LANGUAGES).filter((file) => file.endsWith(".ts"));
const SECOND = 1000;
const BUILD_TIMEOUT = 120 * SECOND;

/** Every code entry point of the five packages, by the name an app imports, as the source file its `exports` names. */
const ENTRY_POINTS: Readonly<Record<string, string>> = {
  "@mapcairn/core": "packages/core/src/index.ts",
  "@mapcairn/core/contracts": "packages/core/src/contracts/index.ts",
  "@mapcairn/theme": "packages/theme/src/index.ts",
  "@mapcairn/map": "packages/map/src/index.ts",
  "@mapcairn/adapter-maplibre": "packages/adapter-maplibre/src/index.ts",
  "@mapcairn/sdk": "packages/sdk/src/index.ts",
  "@mapcairn/sdk/adapter-maplibre": "packages/sdk/src/adapterMaplibre.ts",
  "@mapcairn/sdk/browser": "packages/sdk/src/browser/index.ts",
  "@mapcairn/sdk/browser/element":
    "packages/sdk/src/browser/element/register.ts",
};

const scratch = realpathSync(
  mkdtempSync(path.join(tmpdir(), "mapcairn-language-")),
);
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

interface Chunk {
  readonly type: string;
  readonly moduleIds?: readonly string[];
}

/** The ids of the modules in a production build of `source`, without the bundler's own helpers. */
async function modulesBuiltFrom(code: string): Promise<{
  readonly entry: string;
  readonly ids: readonly string[];
}> {
  const entry = path.join(scratch, "entry.ts");
  writeFileSync(entry, code);
  const { build, defaultClientConditions } = await import("vite");
  const { vanillaExtractPlugin } = await import("@vanilla-extract/vite-plugin");
  const result = await build({
    root: REPO,
    logLevel: "silent",
    configFile: false,
    plugins: [vanillaExtractPlugin()],
    resolve: {
      conditions: ["@mapcairn/source", ...defaultClientConditions],
      // The entry is in a scratch folder with no `node_modules`, so each entry point is named by its source.
      alias: Object.entries(ENTRY_POINTS).map(([specifier, file]) => ({
        find: new RegExp(`^${specifier}$`),
        replacement: path.join(REPO, file),
      })),
    },
    build: {
      write: false,
      minify: false,
      rolldownOptions: { input: entry, external: ["vitest"] },
    },
  });
  const outputs = Array.isArray(result) ? result : [result];
  const ids = outputs
    .flatMap((output) =>
      "output" in output ? (output.output as readonly Chunk[]) : [],
    )
    .flatMap((chunk) => (chunk.type === "chunk" ? (chunk.moduleIds ?? []) : []))
    .filter((id) => !id.startsWith("\0"));
  return { entry, ids };
}

const packPath = (pack: string): string => path.join(LANGUAGES, pack);

/** The pack files among module ids. */
function packsAmong(ids: readonly string[]): string[] {
  return PACKS.filter((pack) =>
    ids.some((id) => id.startsWith(packPath(pack))),
  );
}

/** Imports an entry point and uses it, so every export it has stays in the build. */
const importEntry = (specifier: string, index = 0): string =>
  `import * as entry${index} from ${JSON.stringify(specifier)};\nconsole.log(entry${index});\n`;

/** Imports a pack and uses it, so a build that drops unused code keeps it. */
const importPack = (pack: string, index = 0): string =>
  `import * as pack${index} from ${JSON.stringify(packPath(pack))};\nconsole.log(pack${index});\n`;

describe("an entry point of the SDK", () => {
  it.each(Object.keys(ENTRY_POINTS))(
    "brings no language pack when a page imports all of %s",
    async (specifier) => {
      const { ids } = await modulesBuiltFrom(importEntry(specifier));
      expect(ids.length).toBeGreaterThan(1);
      expect(packsAmong(ids)).toEqual([]);
    },
    BUILD_TIMEOUT,
  );
});

describe("a page's language packs", () => {
  it.each(PACKS)(
    "are exactly %s, and the build holds nothing but its entry and that pack, when it is the one imported",
    async (pack) => {
      const { entry, ids } = await modulesBuiltFrom(importPack(pack));
      expect([...ids].sort()).toEqual([entry, packPath(pack)].sort());
    },
    BUILD_TIMEOUT,
  );

  it(
    "are exactly the ones imported, with all of core in the same page",
    async () => {
      const imported = PACKS.slice(0, 2);
      const { ids } = await modulesBuiltFrom(
        `${importEntry("@mapcairn/core")}${imported.map((pack, index) => importPack(pack, index)).join("")}`,
      );
      expect(packsAmong(ids)).toEqual(imported);
    },
    BUILD_TIMEOUT,
  );
});
