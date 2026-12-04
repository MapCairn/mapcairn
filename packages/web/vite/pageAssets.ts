// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { join } from "node:path";
import type { Plugin, Rollup } from "vite";
import {
  PAGE_ENTRY_FILES,
  type PageAssets,
  type PageAssetsByEntry,
} from "../src/server/pageAssets";

/** What the Worker imports to learn the assets of each page's client entry. */
export const PAGE_ASSETS_MODULE = "virtual:mapcairn/page-assets";

const RESOLVED = `\0${PAGE_ASSETS_MODULE}`;

/** The chunk an entry's file made, which is the one whose facade module is that file. */
function entryChunk(
  bundle: Rollup.OutputBundle,
  file: string,
): Rollup.OutputChunk | undefined {
  return Object.values(bundle).find(
    (output): output is Rollup.OutputChunk =>
      output.type === "chunk" &&
      (output.facadeModuleId ?? "").replaceAll("\\", "/").endsWith(`/${file}`),
  );
}

/**
 * The chunk and every chunk it imports statically, each after the chunks it
 * imports and the entry last, the order the modules are evaluated in and the
 * order their stylesheets must be linked in: what a chunk imports can be
 * overridden by it, never the other way round.
 */
function chunkClosure(
  bundle: Rollup.OutputBundle,
  entry: Rollup.OutputChunk,
): Rollup.OutputChunk[] {
  const seen = new Set<string>();
  const closure: Rollup.OutputChunk[] = [];
  const visit = (chunk: Rollup.OutputChunk): void => {
    if (seen.has(chunk.fileName)) {
      return;
    }
    seen.add(chunk.fileName);
    for (const name of chunk.imports) {
      const imported = bundle[name];
      if (imported?.type === "chunk") {
        visit(imported);
      }
    }
    closure.push(chunk);
  };
  visit(entry);
  return closure;
}

/**
 * The assets of each entry in a client bundle: its script, the chunks it
 * imports statically and the stylesheets of all of them. A chunk only a
 * dynamic `import()` reaches is left out, so a page does not fetch what it
 * may never run.
 * @throws When an entry has no chunk, so a page never ships without its script.
 */
export function collectPageAssets<Name extends string>(
  bundle: Rollup.OutputBundle,
  entries: Readonly<Record<Name, string>>,
): Record<Name, PageAssets> {
  const assets = {} as Record<Name, PageAssets>;
  for (const [name, file] of Object.entries<string>(entries)) {
    const entry = entryChunk(bundle, file);
    if (entry === undefined) {
      throw new Error(
        `The page entry "${name}" (${file}) has no chunk in the client build.`,
      );
    }
    const closure = chunkClosure(bundle, entry);
    const css = closure.flatMap((chunk) => [
      ...(chunk.viteMetadata?.importedCss ?? []),
    ]);
    assets[name as Name] = {
      script: `/${entry.fileName}`,
      preload: closure
        .filter((chunk) => chunk !== entry)
        .map((chunk) => `/${chunk.fileName}`),
      css: [...new Set(css)].map((fileName) => `/${fileName}`),
      dev: false,
    };
  }
  return assets;
}

/** The assets in dev, where each entry is served from source and nothing is hashed. */
function devAssets(): PageAssetsByEntry {
  return Object.fromEntries(
    Object.entries(PAGE_ENTRY_FILES).map(([name, file]) => [
      name,
      { script: `/${file}`, preload: [], css: [], dev: true },
    ]),
  ) as unknown as PageAssetsByEntry;
}

/**
 * Builds one client entry for each page the Worker renders and tells the
 * Worker the hashed addresses of each one, its imports and its stylesheets, as
 * the virtual module `virtual:mapcairn/page-assets`. In dev the module answers
 * with the entries' source addresses.
 *
 * @remarks The client environment builds before the Worker's, so what it
 *   wrote is kept for the Worker's own build (`sharedDuringBuild`). The
 *   bundle is read in `writeBundle`, after Vite has dropped the empty chunks
 *   that only carried a stylesheet, not in `generateBundle`, where they are
 *   still listed. `emitFile` runs in a build only: a dev server has no bundle.
 */
export function pageAssets(): Plugin {
  let built: PageAssetsByEntry | undefined;
  let root = "";
  return {
    name: "mapcairn:page-assets",
    sharedDuringBuild: true,
    configResolved(config) {
      root = config.root;
    },
    resolveId: (id: string) =>
      id === PAGE_ASSETS_MODULE ? RESOLVED : undefined,
    buildStart() {
      if (
        this.environment.name !== "client" ||
        this.environment.mode !== "build"
      ) {
        return;
      }
      for (const [name, file] of Object.entries(PAGE_ENTRY_FILES)) {
        this.emitFile({
          type: "chunk",
          id: join(root, file),
          name: `page-${name}`,
        });
      }
    },
    load(id: string) {
      if (id !== RESOLVED) {
        return undefined;
      }
      if (this.environment.mode === "dev") {
        return `export default ${JSON.stringify(devAssets())};`;
      }
      const known = this.environment.name === "ssr" ? built : undefined;
      return `export default ${JSON.stringify(known ?? null)};`;
    },
    writeBundle(_options, bundle) {
      if (this.environment.name !== "client") {
        return;
      }
      built = collectPageAssets(bundle, PAGE_ENTRY_FILES);
    },
  };
}
