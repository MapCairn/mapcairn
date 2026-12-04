// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { join, resolve } from "node:path";
import type { BuildEnvironment, Plugin, Rollup } from "vite";
import {
  PAGE_ENTRY_FILES,
  type PageAssets,
  type PageAssetsByEntry,
  PRELOADED_MODULES,
  pageEntryFiles,
} from "../src/server/pageAssets";

/** What the Worker imports to learn the assets of each page's client entry. */
export const PAGE_ASSETS_MODULE = "virtual:mapcairn/page-assets";

const RESOLVED = `\0${PAGE_ASSETS_MODULE}`;

/** The chunk a file made, which is the one whose facade module ends with `suffix` (a path from a folder in the repository). */
function chunkOf(
  bundle: Rollup.OutputBundle,
  suffix: string,
): Rollup.OutputChunk | undefined {
  return Object.values(bundle).find(
    (output): output is Rollup.OutputChunk =>
      output.type === "chunk" &&
      (output.facadeModuleId ?? "")
        .replaceAll("\\", "/")
        .endsWith(suffix.startsWith("/") ? suffix : `/${suffix}`),
  );
}

/**
 * The chunks of the modules an entry asks to have preloaded, though only a
 * dynamic `import()` reaches them.
 * @throws When a module has no chunk of its own, so a page never goes without
 *   the preload it was written for (or, worse, has the module in a chunk that
 *   every page loads).
 */
function preloadedChunks(
  bundle: Rollup.OutputBundle,
  name: string,
  modules: readonly string[],
): Rollup.OutputChunk[] {
  return modules.map((module) => {
    const found = chunkOf(bundle, module);
    if (found === undefined) {
      throw new Error(
        `The page entry "${name}" preloads ${module}, which has no chunk of its own in the client build, so it is in a chunk that pages load whether or not they need it.`,
      );
    }
    return found;
  });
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
 * may never run, except the chunks a page names as preloaded: they are
 * preloaded, and their stylesheets are linked after the page's own.
 * @throws When an entry has no chunk, so a page never ships without its script.
 */
export function collectPageAssets<Name extends string>(
  bundle: Rollup.OutputBundle,
  entries: Readonly<Record<Name, string>>,
  preloaded: Readonly<
    Partial<Record<string, readonly string[]>>
  > = PRELOADED_MODULES,
): Record<Name, PageAssets> {
  const assets = {} as Record<Name, PageAssets>;
  for (const [name, file] of Object.entries<string>(entries)) {
    const entry = chunkOf(bundle, file);
    if (entry === undefined) {
      throw new Error(
        `The page entry "${name}" (${file}) has no chunk in the client build.`,
      );
    }
    const closure = chunkClosure(bundle, entry);
    const extra = preloadedChunks(bundle, name, preloaded[name] ?? []);
    const css = [...closure, ...extra].flatMap((chunk) => [
      ...(chunk.viteMetadata?.importedCss ?? []),
    ]);
    assets[name as Name] = {
      script: `/${entry.fileName}`,
      preload: [...closure.filter((chunk) => chunk !== entry), ...extra].map(
        (chunk) => `/${chunk.fileName}`,
      ),
      css: [...new Set(css)].map((fileName) => `/${fileName}`),
      dev: false,
    };
  }
  return assets;
}

/**
 * The client build's inputs: each page's entry file, by the name its chunk is
 * built under (`page-privacy`), as a full path.
 */
export function pageInputs(
  root: string,
  entries: Readonly<Record<string, string>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(entries).map(([name, file]) => [
      `page-${name}`,
      join(root, file),
    ]),
  );
}

/** The assets in dev, where each entry is served from source and nothing is hashed. */
function devAssets(
  entries: Readonly<Record<string, string>>,
): PageAssetsByEntry {
  return Object.fromEntries(
    Object.entries(entries).map(([name, file]) => [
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
 * @remarks The pages' entries are the client environment's inputs, and that
 *   environment is built first (the Cloudflare plugin builds the Worker's in a
 *   later step of its own), so what it wrote is kept for the Worker's build
 *   (`sharedDuringBuild`). The bundle is read in `writeBundle`, after Vite has
 *   dropped the empty chunks that only carried a stylesheet, not in
 *   `generateBundle`, where they are still listed.
 */
export function pageAssets(): Plugin {
  let built: PageAssetsByEntry | undefined;
  let entries: Readonly<Record<string, string>> = PAGE_ENTRY_FILES;
  return {
    name: "mapcairn:page-assets",
    sharedDuringBuild: true,
    config(userConfig, { mode }) {
      const root = resolve(userConfig.root ?? process.cwd());
      return {
        environments: {
          client: {
            build: {
              rolldownOptions: {
                input: pageInputs(root, pageEntryFiles(mode)),
              },
            },
          },
        },
      };
    },
    configResolved(config) {
      entries = pageEntryFiles(config.mode);
    },
    buildApp: {
      order: "pre",
      async handler(builder) {
        await builder.build(builder.environments.client as BuildEnvironment);
      },
    },
    resolveId: (id: string) =>
      id === PAGE_ASSETS_MODULE ? RESOLVED : undefined,
    load(id: string) {
      if (id !== RESOLVED) {
        return undefined;
      }
      if (this.environment.mode === "dev") {
        return `export default ${JSON.stringify(devAssets(entries))};`;
      }
      const known = this.environment.name === "ssr" ? built : undefined;
      return `export default ${JSON.stringify(known ?? null)};`;
    },
    writeBundle(_options, bundle) {
      if (this.environment.name !== "client") {
        return;
      }
      built = collectPageAssets(bundle, entries) as PageAssetsByEntry;
    },
  };
}
