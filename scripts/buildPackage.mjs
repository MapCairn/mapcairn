// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { buildBundle } from "./buildBundle.mjs";
import { hashBuildScripts } from "./buildInputs.mjs";
import {
  bundleOf,
  inlinedPackagesOf,
  NOTICES_FILE,
  VENDOR_FOLDER,
} from "./bundleSettings.mjs";
import {
  declarationBlock,
  withDeclarationBlock,
} from "./declarationBlocks.mjs";
import { isEntryPoint } from "./entryPoint.mjs";
import { buildIcons } from "./icons.mjs";
import { SOURCE_CONDITION } from "./sdkPackages.mjs";
import {
  MAIN_ENTRY,
  nameMainEntry,
  shareMainDeclarations,
} from "./shareDeclarations.mjs";
import {
  sourcePathOf,
  sourcePrefixOf,
  withSourceRoot,
} from "./sourceMapUrl.mjs";

/** The stamp `buildSdk.mjs` compares with the sources and the build scripts, written last. */
export const STAMP_FILE = ".built";

/**
 * The compiler options API Extractor reads declarations with, for the rollup
 * here and for the reports in `apiReports.mjs`.
 */
export const ROLLUP_COMPILER_OPTIONS = {
  target: "ES2022",
  module: "ESNext",
  moduleResolution: "Bundler",
  skipLibCheck: true,
  strict: true,
  lib: ["ES2022", "DOM", "DOM.Iterable"],
};

/** Where the compiler leaves declarations before they are rolled up. */
const DECLARATION_FOLDER = ".declarations";

/**
 * The entry points of a package: the exports that carry the source condition,
 * as the name of the built file (`index`, `contracts`) and its source.
 *
 * @param {Record<string, unknown>} exportsField The manifest `exports`.
 * @returns {Record<string, string>} Output name to source path.
 */
export function entryPointsOf(exportsField) {
  /** @type {Record<string, string>} */
  const entries = {};
  for (const target of Object.values(exportsField)) {
    if (typeof target !== "object" || target === null) {
      continue;
    }
    const source = Reflect.get(target, SOURCE_CONDITION);
    const built = Reflect.get(target, "default");
    if (typeof built === "string" && built.endsWith(".css")) {
      continue;
    }
    if (typeof source !== "string" || typeof built !== "string") {
      throw new Error(`An export needs ${SOURCE_CONDITION} and default.`);
    }
    entries[path.basename(built, ".js")] = source;
  }
  return entries;
}

/**
 * The entry points of a package.
 *
 * @param {Record<string, any>} manifest The package manifest.
 * @returns {Record<string, string>} Output name to source path.
 */
export function entryPointsOfManifest(manifest) {
  return entryPointsOf(manifest.exports ?? {});
}

/**
 * The stylesheet a package ships: an export whose `default` is a `.css` file,
 * with a `types` condition pointing at an empty declaration so TypeScript
 * accepts the import. Its presence is what makes the build compile `.css.ts`
 * files.
 *
 * @param {Record<string, unknown>} exportsField The manifest `exports`.
 * @returns {string | undefined} The file name without its extension.
 */
export function stylesheetOf(exportsField) {
  for (const target of Object.values(exportsField)) {
    const built =
      typeof target === "object" && target !== null
        ? Reflect.get(target, "default")
        : undefined;
    if (typeof built === "string" && built.endsWith(".css")) {
      return path.basename(built, ".css");
    }
  }
  return undefined;
}

/**
 * The stylesheet a package writes by hand: an export whose `default` is a
 * `.css` file with a source of the same name in `src`. The build copies it
 * as it is; a package whose stylesheet is compiled from `.css.ts` files has
 * no such source.
 *
 * @param {string} folder The package folder.
 * @param {string | undefined} stylesheet The name `stylesheetOf` found.
 * @returns {boolean}
 */
export function hasHandWrittenStylesheet(folder, stylesheet) {
  return (
    stylesheet !== undefined &&
    existsSync(path.join(folder, "src", `${stylesheet}.css`))
  );
}

export { inlinedPackagesOf };

/**
 * Whether an import names another package or a built-in rather than a file in
 * this one. Every such import stays external, so the output never bundles a
 * dependency, except a package the manifest lists to inline (itself or one of
 * its subpaths).
 *
 * @param {string} id The import specifier or resolved id.
 * @param {readonly string[]} [inlined] The packages to write into the output.
 * @returns {boolean}
 */
export function isExternal(id, inlined = []) {
  if (inlined.some((name) => id === name || id.startsWith(`${name}/`))) {
    return false;
  }
  return !(id.startsWith(".") || path.isAbsolute(id) || id.startsWith("\0"));
}

/**
 * The file a module is written to, from its chunk name (its path without the
 * extension, below `src` or, for an inlined package, below a `node_modules`
 * folder). vanilla-extract's plugin compiles every `*.css.js` file it meets, so
 * a built `tokens.css.js` would be compiled a second time in a host: such a
 * file is named `*.styles.js`.
 *
 * @param {string} name The chunk name.
 * @returns {string} The path from `dist`.
 */
export function builtFileName(name) {
  const folder = "node_modules/";
  const at = name.lastIndexOf(folder);
  const relative =
    at === -1 ? name : `${VENDOR_FOLDER}/${name.slice(at + folder.length)}`;
  return `${relative.replace(/\.css$/, ".styles")}.js`;
}

/**
 * Builds the JavaScript, one module per source module, with the extensions
 * added to relative imports.
 *
 * @param {string} folder The package folder.
 * @param {Record<string, string>} entries Output name to source path.
 * @param {string | undefined} stylesheet The name of the one stylesheet the
 *   package ships, without its extension, or `undefined` when it has none.
 * @param {readonly string[]} inlined The packages to write into the output.
 */
async function buildJavaScript(folder, entries, stylesheet, inlined) {
  const { build } = await import("vite");
  const plugins = [];
  if (stylesheet !== undefined) {
    const { vanillaExtractPlugin } = await import(
      "@vanilla-extract/vite-plugin"
    );
    plugins.push(vanillaExtractPlugin());
  }
  await build({
    root: folder,
    configFile: false,
    logLevel: "warn",
    plugins,
    build: {
      outDir: "dist",
      emptyOutDir: false,
      sourcemap: true,
      minify: false,
      cssCodeSplit: false,
      lib: {
        formats: ["es"],
        cssFileName: stylesheet,
        entry: Object.fromEntries(
          Object.entries(entries).map(([name, source]) => [
            name,
            path.resolve(folder, source),
          ]),
        ),
      },
      rolldownOptions: {
        external: (/** @type {string} */ id) => isExternal(id, inlined),
        output: {
          // The tarball holds no source text: a map names each source by its
          // path in the package, and the `sourceRoot` set below points at the
          // repository at the version's tag (`sourceMapUrl.mjs`).
          sourcemapExcludeSources: true,
          sourcemapPathTransform: (source, mapPath) =>
            sourcePathOf(folder, mapPath, source),
          preserveModules: true,
          preserveModulesRoot: "src",
          entryFileNames: (chunk) => builtFileName(chunk.name),
          assetFileNames: "[name][extname]",
        },
      },
    },
  });
}

/**
 * The text of an inlined package's module as `dist` keeps it: the bundler's
 * comment that names the file in this machine's install tree and the link to
 * its source map are removed, since the map is not shipped and the module is
 * another project's built file (its licence is in the notices file).
 *
 * @param {string} text The module as the build wrote it.
 * @returns {string}
 */
export function vendoredText(text) {
  return `${text
    .replace(/^\/\/ [^\n]*node_modules[^\n]*\n/gm, "")
    .replace(/\n*\/\/# sourceMappingURL=[^\n]*\s*$/, "")
    .trimEnd()}\n`;
}

/**
 * Makes the modules of inlined packages under `dist/vendor` what the tarball
 * holds: their source maps are deleted and their text goes through
 * `vendoredText`.
 *
 * @param {string} dist The package's `dist` folder.
 */
function settleVendored(dist) {
  const folder = path.join(dist, VENDOR_FOLDER);
  if (!existsSync(folder)) {
    return;
  }
  for (const entry of readdirSync(folder, {
    recursive: true,
    withFileTypes: true,
  })) {
    const file = path.join(entry.parentPath, entry.name);
    if (entry.name.endsWith(".map")) {
      rmSync(file);
    } else if (entry.isFile()) {
      writeFileSync(file, vendoredText(readFileSync(file, "utf8")));
    }
  }
}

/**
 * Sets the `sourceRoot` of every source map under a folder.
 *
 * @param {string} folder The folder to read, recursively.
 * @param {string} root What `sourcePrefixOf` returns.
 */
function setSourceRoots(folder, root) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      setSourceRoots(file, root);
    } else if (entry.name.endsWith(".js.map")) {
      writeFileSync(file, withSourceRoot(readFileSync(file, "utf8"), root));
    }
  }
}

/**
 * Builds the entries a manifest lists under `mapcairn.standalone` as modules
 * that import nothing: each one's own code and the code of the package it
 * re-exports are written into one file, with no source map. The language packs
 * of `core` and of the umbrella are such files, so a page with no build step
 * can load one under either name.
 * The re-exported package is resolved as an app resolves it, to its built
 * `dist`, so it is built first.
 *
 * @param {string} folder The package folder.
 * @param {Record<string, string>} entries Output name to source path.
 */
async function buildStandalone(folder, entries) {
  const { build } = await import("vite");
  // One build for each entry, so no two share a chunk and each stays one file
  // that imports nothing.
  for (const [name, source] of Object.entries(entries)) {
    await build({
      root: folder,
      configFile: false,
      logLevel: "warn",
      build: {
        outDir: "dist",
        emptyOutDir: false,
        // A pack is data, and a map of it would carry the text a second time.
        sourcemap: false,
        minify: false,
        lib: {
          formats: ["es"],
          entry: { [name]: path.resolve(folder, source) },
        },
        rolldownOptions: { output: { entryFileNames: "[name].js" } },
      },
    });
  }
}

/**
 * Emits declarations for every source file into a scratch folder.
 *
 * @param {string} folder The package folder.
 */
function emitDeclarations(folder) {
  const tsc = path.join(
    path.dirname(
      createRequire(import.meta.url).resolve("typescript/package.json"),
    ),
    "bin",
    "tsc",
  );
  const result = spawnSync(
    process.execPath,
    [
      tsc,
      "-p",
      path.join(folder, "tsconfig.json"),
      "--declaration",
      "--emitDeclarationOnly",
      "--noEmit",
      "false",
      "--outDir",
      path.join(folder, "dist", DECLARATION_FOLDER),
    ],
    { cwd: folder, stdio: "inherit" },
  );
  if (result.status !== 0) {
    throw new Error("tsc could not emit declarations.");
  }
}

/**
 * Rolls the declarations of one entry point into a single `.d.ts`.
 *
 * @param {string} folder The package folder.
 * @param {string} name The built file name.
 * @param {string} source The entry point's source path.
 * @param {string} packageJsonFullPath The manifest path.
 * @param {string[]} [bundledPackages] Packages whose declarations are inlined,
 *   so the file imports none of them.
 */
async function rollUpDeclarations(
  folder,
  name,
  source,
  packageJsonFullPath,
  bundledPackages = [],
) {
  const { Extractor, ExtractorConfig, ExtractorLogLevel } = await import(
    "@microsoft/api-extractor"
  );
  const entry = path
    .join("dist", DECLARATION_FOLDER, source.replace(/^\.\/src\//, ""))
    .replace(/\.tsx?$/, ".d.ts");
  const config = ExtractorConfig.prepare({
    configObjectFullPath: undefined,
    packageJsonFullPath,
    configObject: {
      projectFolder: folder,
      mainEntryPointFilePath: path.join("<projectFolder>", entry),
      bundledPackages,
      compiler: {
        overrideTsconfig: {
          compilerOptions: ROLLUP_COMPILER_OPTIONS,
        },
      },
      apiReport: { enabled: false },
      docModel: { enabled: false },
      tsdocMetadata: { enabled: false },
      dtsRollup: {
        enabled: true,
        untrimmedFilePath: path.join("<projectFolder>", "dist", `${name}.d.ts`),
      },
      messages: {
        compilerMessageReporting: {
          default: { logLevel: ExtractorLogLevel.Warning },
        },
        extractorMessageReporting: {
          default: { logLevel: ExtractorLogLevel.None },
          "ae-wrong-input-file-type": { logLevel: ExtractorLogLevel.Error },
        },
        tsdocMessageReporting: {
          default: { logLevel: ExtractorLogLevel.None },
        },
      },
    },
  });
  const result = Extractor.invoke(config, {
    localBuild: true,
    showVerboseMessages: false,
  });
  if (!result.succeeded) {
    throw new Error(`API Extractor failed for ${name}.`);
  }
}

/**
 * Adds the `declare global` and `declare module` blocks the manifest names
 * (`mapcairn.declarationBlocks`, output name to source file) to the rolled-up
 * declaration files, because API Extractor drops them.
 *
 * @param {object} input
 * @param {Record<string, any>} input.manifest
 * @param {import("./bundleSettings.mjs").BundleSettings | undefined} input.bundle
 * @param {string} input.dist
 * @param {(source: string) => string} input.declarationOf Where `tsc` emitted a source file's declarations.
 */
function appendDeclarationBlocks({ manifest, bundle, dist, declarationOf }) {
  const mainEntry = bundle?.main;
  for (const [name, source] of Object.entries(
    manifest.mapcairn?.declarationBlocks ?? {},
  )) {
    const target = path.join(dist, `${name}.d.ts`);
    const block = declarationBlock(
      readFileSync(declarationOf(`./${source}`), "utf8"),
      { inEntry: name === mainEntry, entryFile: `./${mainEntry}.js` },
    );
    writeFileSync(
      target,
      withDeclarationBlock(readFileSync(target, "utf8"), block),
    );
  }
}

/**
 * Builds one SDK package into `dist`: JavaScript, rolled-up declarations and,
 * for a package that compiles styles, its stylesheet. A stamp file is written
 * last, so `buildSdk.mjs` can tell a finished build from a partial one.
 *
 * @param {string} folder The package folder.
 */
export async function buildPackage(folder) {
  const started = new Date();
  const manifestPath = path.join(folder, "package.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const bundle = bundleOf(manifest);
  const allEntries = entryPointsOfManifest(manifest);
  const bundleNames = new Set(bundle?.entries ?? []);
  const standaloneNames = new Set(manifest.mapcairn?.standalone ?? []);
  /** @param {(name: string) => boolean} wanted */
  const entriesWhere = (wanted) =>
    Object.fromEntries(
      Object.entries(allEntries).filter(([name]) => wanted(name)),
    );
  const bundleEntries = entriesWhere((name) => bundleNames.has(name));
  const standaloneEntries = entriesWhere((name) => standaloneNames.has(name));
  const entries = entriesWhere(
    (name) => !(bundleNames.has(name) || standaloneNames.has(name)),
  );
  const stylesheet = stylesheetOf(manifest.exports ?? {});
  const handWritten = hasHandWrittenStylesheet(folder, stylesheet);
  const dist = path.join(folder, "dist");
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  buildIcons(folder, NOTICES_FILE);

  await buildJavaScript(
    folder,
    entries,
    handWritten ? undefined : stylesheet,
    inlinedPackagesOf(manifest),
  );
  settleVendored(dist);
  setSourceRoots(dist, sourcePrefixOf(manifest));
  if (stylesheet !== undefined) {
    // A stylesheet has no types, and a project that checks side-effect imports
    // (`noUncheckedSideEffectImports`) fails on an import it cannot resolve.
    writeFileSync(path.join(dist, `${stylesheet}.css.d.ts`), "export {};\n");
  }
  if (stylesheet !== undefined && handWritten) {
    copyFileSync(
      path.join(folder, "src", `${stylesheet}.css`),
      path.join(dist, `${stylesheet}.css`),
    );
  }
  if (Object.keys(standaloneEntries).length > 0) {
    await buildStandalone(folder, standaloneEntries);
  }
  if (bundle !== undefined) {
    await buildBundle({ folder, bundle, entries: bundleEntries });
    // The stylesheet is a file a page links, and a project that checks
    // side-effect imports needs something to resolve it to.
    writeFileSync(path.join(dist, `${bundle.main}.css.d.ts`), "export {};\n");
  }
  emitDeclarations(folder);
  const declarationOf = (/** @type {string} */ source) =>
    path
      .join(dist, DECLARATION_FOLDER, source.replace(/^\.\/src\//, ""))
      .replace(/\.tsx?$/, ".d.ts");
  const bundledPackages = Object.keys(manifest.dependencies ?? {}).filter(
    (dependency) => dependency.startsWith("@mapcairn/"),
  );
  for (const [name, source] of Object.entries(bundleEntries)) {
    await rollUpDeclarations(
      folder,
      name,
      source,
      manifestPath,
      bundledPackages,
    );
  }
  // The main entry rolls up first, so the others can import its types from the
  // package by name instead of repeating them.
  const ordered = Object.entries({ ...entries, ...standaloneEntries }).sort(
    ([a], [b]) => Number(b === MAIN_ENTRY) - Number(a === MAIN_ENTRY),
  );
  for (const [name, source] of ordered) {
    const main = entries[MAIN_ENTRY];
    if (name !== MAIN_ENTRY && main !== undefined) {
      shareMainDeclarations(
        path.join(dist, DECLARATION_FOLDER),
        declarationOf(main),
        declarationOf(source),
      );
    }
    await rollUpDeclarations(folder, name, source, manifestPath);
    if (name !== MAIN_ENTRY) {
      nameMainEntry(path.join(dist, `${name}.d.ts`), manifest.name);
    }
  }
  appendDeclarationBlocks({
    manifest,
    bundle,
    dist,
    declarationOf,
  });
  rmSync(path.join(dist, DECLARATION_FOLDER), { recursive: true, force: true });
  // The stamp holds the hash of the build scripts, so a change to them builds
  // again, and the same sources and scripts still pack to the same tarball.
  // Its time is the one the build started, so an edit made while it ran is
  // newer than the stamp and builds again.
  const stamp = path.join(dist, STAMP_FILE);
  writeFileSync(stamp, hashBuildScripts());
  utimesSync(stamp, started, started);
}

if (isEntryPoint(import.meta.url)) {
  await buildPackage(process.cwd());
}
