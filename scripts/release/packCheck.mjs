// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Fails when a tarball of an SDK package would hold something it should not,
 * or lacks something its manifest points at.
 *
 *   pnpm run pack:check
 *
 * It lists each package with `npm pack --dry-run --json`, so it writes no
 * tarball, and works on a private package (npm packs one; only `publish`
 * refuses). `consumerCheck.mjs` packs the real tarballs.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import {
  bundleOf,
  inlinedPackagesOf,
  NOTICES_FILE,
  VENDOR_FOLDER,
} from "../bundleSettings.mjs";
import { isEntryPoint } from "../entryPoint.mjs";
import { iconSettingsOf } from "../icons.mjs";
import {
  reactInBuiltFile,
  reactManifestEntries,
  UNREADABLE_SCRIPT,
} from "../noReact.mjs";
import { SDK_PACKAGES, SOURCE_CONDITION } from "../sdkPackages.mjs";
import { sourcePrefixOf } from "../sourceMapUrl.mjs";
import { parsePackListing, runNpm } from "./npm.mjs";
import { packPackage } from "./packPackage.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

/** The packages that are packed, in release order. */
export const PACKAGES = SDK_PACKAGES;

/**
 * The most a tarball may weigh, in bytes of the packed `.tgz`. `core`, `theme`,
 * `map` and `adapter-maplibre` are set at the size each has (480,602, 62,679,
 * 441,903 and 65,083 bytes) plus 1%, rounded up to the next 1,000, so a bundled
 * dependency, a stray data file or a source text in a source map fails. `core`
 * was raised for the request error family (`ServiceError`,
 * `failureKindForStatus`, the request failure kinds and their message keys). `sdk`
 * keeps the earlier rule, about one and a half times the size of what it holds
 * outside the bundle (see `BUNDLE_CEILINGS`). Raising one is a deliberate edit
 * in a pull request.
 *
 * @type {Record<string, number>}
 */
export const SIZE_CEILINGS = {
  core: 486_000,
  theme: 64_000,
  map: 447_000,
  "adapter-maplibre": 66_000,
  sdk: 25_000,
};

/**
 * The most the files of a package's bundle may weigh, in gzipped bytes: each
 * of its `dist` files that starts with the name of a bundle entry (`browser`),
 * and the notices file, each gzipped alone and added up. Just above what the
 * bundle weighs now plus 1%, rounded up to the next 1,000 (736,000 against
 * about 728,451), so a second copy of the
 * engine (about 303 kilobytes gzipped) does not fit. The
 * rest of such a package is measured the same way and stays under
 * `SIZE_CEILINGS`. Raising one is a deliberate edit in a pull request.
 *
 * @type {Record<string, number>}
 */
export const BUNDLE_CEILINGS = {
  sdk: 736_000,
};

/**
 * The share of a bundle ceiling that is used before the check warns that the
 * headroom is thin: under 3% of the ceiling left (713,920 bytes of 736,000).
 * `docs/guides/releasing.md` says what a change that crosses it does.
 */
export const HEADROOM_WARNING_SHARE = 0.97;

/**
 * The warning for a bundle that is within its ceiling but close to it.
 *
 * @param {number} bundleBytes The bundle's gzipped size.
 * @param {number} ceiling Its ceiling.
 * @returns {string | undefined} `undefined` while there is room.
 */
export function bundleHeadroomWarning(bundleBytes, ceiling) {
  if (
    ceiling === 0 ||
    bundleBytes > ceiling ||
    bundleBytes <= ceiling * HEADROOM_WARNING_SHARE
  ) {
    return undefined;
  }
  return `bundle: ${bundleBytes} bytes gzipped leaves less than 3% of the ceiling of ${ceiling} (under ${Math.round(ceiling * HEADROOM_WARNING_SHARE)} is room): say in the pull request what grew and take it out, or raise the ceiling with the reason`;
}

/**
 * The `files` every SDK package declares: the build, without its stamp, and
 * the `NOTICE` file, which npm does not add by itself.
 */
export const EXPECTED_FILES_FIELD = ["dist", "!dist/.built", "NOTICE"];

/**
 * The committed data files a package ships at its root, beside `dist`, by
 * package name. The theme package ships its design tokens
 * (`scripts/designTokens.mjs` writes and checks the file).
 *
 * @type {Record<string, string[]>}
 */
export const DATA_FILES = {
  "@mapcairn/theme": ["tokens.json"],
};

/**
 * The files at the top of every tarball: the three npm always adds, whatever
 * `files` says, and `NOTICE`, which the licence asks to travel with the code.
 */
const ROOT_FILES = new Set(["package.json", "README.md", "LICENSE", "NOTICE"]);

/**
 * The endings a file under `dist` may have: JavaScript, its source map,
 * declarations and a stylesheet. Nothing else is built, so a data file, an
 * image, a font or a tile archive is not on it.
 */
const DIST_ENDING = /\.(?:js|js\.map|d\.ts|css)$/;

/** Names of tests and snapshots, which never belong in a tarball. */
const TEST_NAME = /(?:\.(?:test|spec)\.|\.snap\.|(?:^|\/)__\w+__\/)/;

/**
 * Why a path in a tarball is not allowed, or `undefined` when it is. A
 * tarball may hold the root files above, the package's own data files
 * (`DATA_FILES`, passed as `extraRootFiles`) and files under `dist` with a
 * built ending, and no dotfile (a `.built` stamp or `.env` file) anywhere.
 *
 * @param {string} file The path in the tarball, with forward slashes.
 * @param {readonly string[]} [extraRootFiles] Root files this package may
 *   hold besides the usual four: the notices file of a bundle.
 * @returns {string | undefined}
 */
export function classifyFile(file, extraRootFiles = []) {
  if (file.split("/").some((part) => part.startsWith("."))) {
    return `${file}: a dotfile`;
  }
  if (ROOT_FILES.has(file) || extraRootFiles.includes(file)) {
    return undefined;
  }
  if (!file.startsWith("dist/")) {
    return `${file}: outside the allowed set (dist, package.json, README.md, LICENSE, NOTICE, and the package's own data files)`;
  }
  if (/(?:^|\/)__\w+__\//.test(file)) {
    return `${file}: a snapshot`;
  }
  if (TEST_NAME.test(file)) {
    return `${file}: a test or snapshot file`;
  }
  if (!DIST_ENDING.test(file)) {
    return `${file}: an extension a build does not produce (allowed under dist: .js, .js.map, .d.ts, .css)`;
  }
  return undefined;
}

/**
 * The files a manifest's `exports` and `types` point at, relative to the
 * package and without `./`, in the order they are declared. The
 * `@mapcairn/source` condition is left out: it points at a file in this
 * repository that a tarball does not hold. The packed manifest drops it
 * (`packPackage.mjs`), and `sourceConditionProblems` fails one that keeps it.
 *
 * @param {Record<string, any>} manifest The package manifest.
 * @returns {string[]}
 */
export function exportTargetsOf(manifest) {
  /** @type {string[]} */
  const targets = [];
  /** @param {unknown} value */
  const collect = (value) => {
    if (typeof value === "string") {
      targets.push(value);
      return;
    }
    if (typeof value === "object" && value !== null) {
      for (const [condition, nested] of Object.entries(value)) {
        if (condition !== SOURCE_CONDITION) {
          collect(nested);
        }
      }
    }
  };
  collect(manifest.types);
  collect(manifest.exports);
  return [...new Set(targets.map((target) => target.replace(/^\.\//, "")))];
}

/**
 * Whether a value holds the source condition at any depth.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function namesSourceCondition(value) {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return Object.entries(value).some(
    ([condition, nested]) =>
      condition === SOURCE_CONDITION || namesSourceCondition(nested),
  );
}

/**
 * Where a packed manifest still names the source condition, whose files a
 * tarball does not hold: each entry of `exports`, and any other field (such as
 * `imports` or `typesVersions`), which the pack does not rewrite. The
 * manifests in the repository name it on purpose, so this reads the manifest
 * from a tarball, never from a folder.
 *
 * @param {Record<string, any>} manifest The manifest inside a tarball.
 * @returns {string[]}
 */
export function sourceConditionProblems(manifest) {
  const { exports: exportsField, ...rest } = manifest;
  const message = `names the ${SOURCE_CONDITION} condition, whose files a tarball does not hold`;
  const problems = Object.entries(exportsField ?? {})
    .filter(([, target]) => namesSourceCondition(target))
    .map(([entry]) => `exports[${JSON.stringify(entry)}]: ${message}`);
  if (JSON.stringify(rest).includes(SOURCE_CONDITION)) {
    problems.push(`package.json outside exports: ${message}`);
  }
  return problems;
}

/** The licence every SDK package declares. */
export const EXPECTED_LICENCE = "Apache-2.0";

/**
 * The repository URL every SDK package declares. npm's trusted publishing
 * compares it with the GitHub repository the release workflow runs in and
 * refuses a publish when they differ, so it is npm's normalised form with the
 * owner's capitalisation.
 */
export const EXPECTED_REPOSITORY_URL =
  "git+https://github.com/MapCairn/mapcairn.git";

/** Where the issues of every SDK package are filed. */
export const EXPECTED_BUGS_URL = "https://github.com/MapCairn/mapcairn/issues";

/**
 * What is missing or wrong in the fields the npm page shows beside the
 * README: a repository with the package's own directory, a homepage, the
 * issue tracker, keywords and a description.
 *
 * @param {Record<string, any>} manifest The package manifest.
 * @returns {string[]}
 */
export function metadataProblems(manifest) {
  /** @type {string[]} */
  const problems = [];
  const directory = `packages/${String(manifest.name).replace(/^@[^/]+\//, "")}`;
  const repository = manifest.repository;
  if (typeof repository !== "object" || repository === null) {
    problems.push(
      `repository: must be an object with type, url and directory, found ${JSON.stringify(repository)}`,
    );
  } else {
    if (repository.url !== EXPECTED_REPOSITORY_URL) {
      problems.push(
        `repository.url: must be "${EXPECTED_REPOSITORY_URL}", found ${JSON.stringify(repository.url)}`,
      );
    }
    if (repository.directory !== directory) {
      problems.push(
        `repository.directory: must be "${directory}", found ${JSON.stringify(repository.directory)}`,
      );
    }
  }
  if (typeof manifest.homepage !== "string" || manifest.homepage === "") {
    problems.push("homepage: must be set");
  }
  if (manifest.bugs?.url !== EXPECTED_BUGS_URL) {
    problems.push(
      `bugs.url: must be "${EXPECTED_BUGS_URL}", found ${JSON.stringify(manifest.bugs?.url)}`,
    );
  }
  const { keywords } = manifest;
  if (
    !Array.isArray(keywords) ||
    keywords.length === 0 ||
    !keywords.every((word) => typeof word === "string" && word !== "")
  ) {
    problems.push("keywords: must be a non-empty list of words");
  }
  if (
    typeof manifest.description !== "string" ||
    manifest.description.trim() === ""
  ) {
    problems.push("description: must be set");
  }
  return problems;
}

/**
 * The map of a module compiled from a `*.css.ts` file. The plugin that
 * compiles it records no source, so an empty list is what the build writes.
 */
const STYLES_MAP = /\.styles\.js\.map$/;

/**
 * A module compiled from a `*.css.ts` file that only has side effects (the
 * adapter's engine styles) holds nothing but this comment, so the build writes
 * no source map for it: there is nothing to map.
 */
const EMPTY_STYLES_MODULE = /^\s*\/\* empty css\s*\*\/\s*$/;

/**
 * Scripts the build writes with no source map: the entry points (which only
 * re-export) are found through `exports`, rolldown's helper module sits
 * under `dist/_virtual`, and an inlined package's modules, which are another
 * project's built files, sit under `dist/vendor` (the build removes their maps).
 */
const UNMAPPED_SCRIPT_FOLDERS = ["dist/_virtual/", `dist/${VENDOR_FOLDER}/`];

/**
 * What is wrong with a source map, and the files it names. A map holds the
 * `mappings`, `sources` that are paths inside the package's `src`, a
 * `sourceRoot` that is the package's folder in the repository at the tag of its
 * version (`sourcePrefixOf`), and no source text: the text is left out so the
 * tarball stays small, and a root that is an address, unlike a relative path to
 * a file the tarball lacks, is not read from disk by a bundler's source map
 * loader.
 *
 * @param {string} file The map's path in the tarball, such as `dist/a/b.js.map`.
 * @param {string | undefined} text The map's text, `undefined` when unreadable.
 * @param {string} prefix What `sourcePrefixOf` gives for the package.
 * @returns {{ problems: string[], sources: string[] }} The sources are paths
 *   relative to the package that resolve into its `src`.
 */
export function checkSourceMap(file, text, prefix) {
  /** @type {string[]} */
  const problems = [];
  /** @type {string[]} */
  const sources = [];
  let map;
  try {
    map = JSON.parse(text ?? "");
  } catch {
    return { problems: [`${file}: not a readable source map`], sources };
  }
  if (map.sourceRoot !== prefix) {
    problems.push(
      `${file}: sourceRoot must be ${prefix}, found ${JSON.stringify(map.sourceRoot)}`,
    );
  }
  const isArray = Array.isArray(map.sources);
  if (!isArray || (map.sources.length === 0 && !STYLES_MAP.test(file))) {
    problems.push(`${file}: has no sources`);
  }
  if (
    !(
      STYLES_MAP.test(file) ||
      (typeof map.mappings === "string" && map.mappings !== "")
    )
  ) {
    problems.push(`${file}: has no mappings`);
  }
  if (
    Array.isArray(map.sourcesContent) &&
    map.sourcesContent.some((content) => content)
  ) {
    problems.push(
      `${file}: carries its source text in sourcesContent, which the tarball leaves out (sourcemapExcludeSources)`,
    );
  }
  for (const source of isArray ? map.sources : []) {
    const inside =
      typeof source === "string" ? path.posix.normalize(source) : "";
    if (inside.startsWith("src/") && !inside.split("/").includes("..")) {
      sources.push(inside);
    } else {
      problems.push(
        `${file}: source ${JSON.stringify(source)} is not a path inside the package's src`,
      );
    }
  }
  return { problems, sources };
}

/**
 * What is wrong with the declaration files that must carry a `declare global`
 * or `declare module` block (`mapcairn.declarationBlocks` in the manifest):
 * API Extractor drops such a block, so the build adds it back, and a packed
 * file without it would teach a project nothing about the element.
 *
 * @param {Record<string, any>} manifest
 * @param {(file: string) => string | undefined} readFile
 * @returns {string[]}
 */
function declarationBlockProblems(manifest, readFile) {
  return Object.keys(manifest.mapcairn?.declarationBlocks ?? {}).flatMap(
    (name) => {
      const file = `dist/${name}.d.ts`;
      const text = readFile(file);
      if (text === undefined) {
        return [
          `${file}: the manifest names a declaration block for it, but the tarball has no such file`,
        ];
      }
      if (/^declare (?:global|module)\b/m.test(text)) {
        return [];
      }
      return [
        `${file}: the manifest names a declaration block for it, but the packed file has no declare global or declare module (API Extractor drops them and the build adds them back: run pnpm run build:sdk)`,
      ];
    },
  );
}

/**
 * Whether a path in the tarball is a file of the package's bundle: under
 * `dist`, named for one of the bundle's entries, such as `dist/browser.js`,
 * `dist/browser-engine-AbC.js` or `dist/browser-worker-AbC.js`.
 *
 * @param {string} file
 * @param {{ entries: string[] } | undefined} bundle
 * @returns {boolean}
 */
function isBundleFile(file, bundle) {
  if (bundle === undefined || !file.startsWith("dist/")) {
    return false;
  }
  const name = file.slice("dist/".length);
  return bundle.entries.some(
    (entry) => name.startsWith(`${entry}.`) || name.startsWith(`${entry}-`),
  );
}

/**
 * What is wrong with one source map in the tarball: the bundle has none, any
 * other map needs its script and must name files in the package's own `src`.
 *
 * @param {{
 *   file: string,
 *   present: Set<string>,
 *   readFile: (file: string) => string | undefined,
 *   sourceExists: (source: string) => boolean,
 *   bundle?: { entries: string[] },
 *   prefix: string,
 * }} input
 * @returns {string[]}
 */
function sourceMapProblems({
  file,
  present,
  readFile,
  sourceExists,
  bundle,
  prefix,
}) {
  const script = file.slice(0, -".map".length);
  if (isBundleFile(script, bundle)) {
    return [
      `${file}: a source map of the bundle, whose maps would name other packages' files`,
    ];
  }
  if (!present.has(script)) {
    return [`${file}: a source map with no script`];
  }
  const checked = checkSourceMap(file, readFile(file), prefix);
  return [
    ...checked.problems,
    ...checked.sources
      .filter((entry) => !sourceExists(entry))
      .map((entry) => `${file}: source ${entry} is not a file in the package`),
  ];
}

/**
 * What is wrong with the files under `dist/vendor`: each one must be a module
 * of a package the manifest lists in `mapcairn.inline`, since these files have
 * no source map to say what they were built from.
 *
 * @param {string[]} paths Paths in the tarball.
 * @param {readonly string[]} inlined The packages the manifest lists to inline.
 * @returns {string[]}
 */
function vendorProblems(paths, inlined) {
  const folder = `dist/${VENDOR_FOLDER}/`;
  return paths
    .filter((file) => file.startsWith(folder))
    .filter(
      (file) => !inlined.some((name) => file.startsWith(`${folder}${name}/`)),
    )
    .map(
      (file) =>
        `${file}: not the module of a package listed in mapcairn.inline`,
    );
}

/**
 * What is wrong with the files under `dist`, beyond their names: a script
 * needs a readable source map that names files in `src` (an entry point,
 * rolldown's helper module and an inlined package's module are the
 * exceptions), a map needs its script,
 * and a declaration or stylesheet must be one an export names. A file
 * a build did not make, such as a stray `dist/secret.js`, has none of these.
 *
 * @param {{
 *   paths: string[],
 *   targets: string[],
 *   readFile: (file: string) => string | undefined,
 *   sourceExists: (source: string) => boolean,
 *   bundle?: { entries: string[] },
 *   prefix: string,
 * }} input
 * @returns {string[]}
 */
function buildProblems({
  paths,
  targets,
  readFile,
  sourceExists,
  bundle,
  prefix,
}) {
  /** @type {string[]} */
  const problems = [];
  const present = new Set(paths);
  const named = new Set(targets);
  for (const file of paths.filter((entry) => entry.startsWith("dist/"))) {
    if (file.endsWith(".js") && !present.has(`${file}.map`)) {
      if (
        named.has(file) ||
        UNMAPPED_SCRIPT_FOLDERS.some((folder) => file.startsWith(folder)) ||
        isBundleFile(file, bundle)
      ) {
        continue;
      }
      if (
        file.endsWith(".styles.js") &&
        EMPTY_STYLES_MODULE.test(readFile(file) ?? "")
      ) {
        continue;
      }
      problems.push(
        `${file}: no source map, so nothing says what it was built from`,
      );
    } else if (file.endsWith(".js.map")) {
      problems.push(
        ...sourceMapProblems({
          file,
          present,
          readFile,
          sourceExists,
          bundle,
          prefix,
        }),
      );
    } else if (/\.(?:d\.ts|css)$/.test(file) && !named.has(file)) {
      problems.push(
        `${file}: not named by exports or types, so no build step is known to make it`,
      );
    }
  }
  return problems;
}

/** A built language pack: `dist/languages-af.js`, one for each language the package ships. */
const LANGUAGE_PACK = /^dist\/languages-[\w-]+\.js$/;

/** The folders of the package a pack comes from and of the umbrella that copies it. */
const CORE = "core";
const UMBRELLA = "sdk";

/** The most one language pack may weigh gzipped, in bytes: about the size of the largest today with room to grow, so a pack stays a small download of its own. */
export const LANGUAGE_PACK_CEILING = 15_000;

/** A built pack without the comment on its first line, which names the file the bundler read it from and so differs between packages. */
const withoutSourceComment = (/** @type {string} */ text) =>
  text.replace(/^\/\/[^\n]*\n/, "");

/** String literals and comments, which the scan for module references reads past. */
const STRINGS_AND_COMMENTS =
  /("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;

/**
 * Any way a module reaches another, except a type import (which a build
 * erases): `import x from`, `import { x } from`, `import "x"`, `import("x")`
 * and `export * from` or `export { x } from`, each over any number of lines
 * and with or without spaces. Strings and comments are read past first, so a
 * message that holds the word does not count.
 *
 * @param {string} text A script or module source.
 * @returns {string[]} The first line of each reference found, so a message can name it.
 */
export function moduleReferences(text) {
  const code = text.replace(STRINGS_AND_COMMENTS, (_, string) =>
    string === undefined ? " " : '""',
  );
  const found = [
    ...code.matchAll(/\bimport\b(?!\s+type\b)\s*(?:[{*"(]|[\w$])/g),
    ...code.matchAll(
      /\bexport\b\s*(?:type\s+)?(?:\*(?:\s*as\s+[\w$]+)?|\{[^{}]*\})\s*from\b/g,
    ),
  ];
  return found.map(([match]) => match.split("\n")[0] ?? match);
}

/**
 * What is wrong with a tarball's language packs. A language is opt-in: a pack
 * imports nothing, so a page that loads it alone gets that language and no
 * more, and no other file names a pack, so nothing a page loads brings one
 * along. (`languageOptIn.test.ts` proves the same of the source; this reads
 * what is shipped.)
 *
 * Each pack is also held to {@link LANGUAGE_PACK_CEILING}, and the umbrella's
 * copy of a pack must be core's own file (`copyOf` reads it), so the two can
 * never say different things.
 *
 * @param {{ paths: string[], readFile: (file: string) => string | undefined, copyOf?: (file: string) => string | undefined }} input
 * @returns {string[]}
 */
function languagePackProblems({ paths, readFile, copyOf }) {
  const packs = paths.filter((file) => LANGUAGE_PACK.test(file));
  const names = packs.map((file) => path.posix.basename(file));
  const packsProblems = packs.flatMap((file) => {
    const text = readFile(file) ?? "";
    const problems = [];
    if (gzipSync(text).length > LANGUAGE_PACK_CEILING) {
      problems.push(
        `${file}: ${gzipSync(text).length} bytes gzipped, over the ${LANGUAGE_PACK_CEILING} one language may have`,
      );
    }
    if (copyOf !== undefined) {
      const core = copyOf(file);
      if (core === undefined) {
        problems.push(`${file}: core ships no pack of this name to copy`);
      } else if (withoutSourceComment(core) !== withoutSourceComment(text)) {
        problems.push(
          `${file}: differs from the pack in core, whose copy it is`,
        );
      }
    }
    return problems;
  });
  return [
    ...packsProblems,
    ...namesProblems({ paths, names, packs, readFile }),
  ];
}

/**
 * What is wrong with the files that import a pack, or a pack that imports.
 *
 * @param {{ paths: string[], names: string[], packs: string[], readFile: (file: string) => string | undefined }} input
 * @returns {string[]}
 */
function namesProblems({ paths, names, packs, readFile }) {
  return paths
    .filter((file) => file.startsWith("dist/") && file.endsWith(".js"))
    .flatMap((file) => {
      const text = readFile(file) ?? "";
      if (packs.includes(file)) {
        return moduleReferences(text).length > 0
          ? [
              `${file}: a language pack imports nothing, so a page can load it alone`,
            ]
          : [];
      }
      return names
        .filter((name) => text.includes(name))
        .map(
          (name) =>
            `${file}: names ${name}, so loading it would bring a language the page did not ask for`,
        );
    });
}

/**
 * What a tarball holds of React: an entry of the packed manifest that names a
 * React-only package, and each packed script and declaration that imports React or bundles a
 * copy of it. No SDK package may have either (`pnpm run noreact:check` reads
 * the source and the install tree; this reads what is shipped).
 *
 * @param {{ manifest: Record<string, unknown>, paths: string[], readFile: (file: string) => string | undefined }} input
 * @returns {string[]}
 */
function reactProblems({ manifest, paths, readFile }) {
  const entries = reactManifestEntries(manifest).map(
    (entry) => `package.json: ${entry}, but no SDK package may ask for React`,
  );
  const scripts = paths
    .filter(
      (file) =>
        file.startsWith("dist/") &&
        (file.endsWith(".js") || file.endsWith(".d.ts")),
    )
    .flatMap((file) =>
      reactInBuiltFile(readFile(file) ?? "").map((found) =>
        found === UNREADABLE_SCRIPT
          ? `${file}: ${found}`
          : `${file}: ${found}, but no SDK package may hold React`,
      ),
    );
  return [...entries, ...scripts];
}

/**
 * What the given files weigh gzipped, each alone, added up.
 *
 * @param {string[]} files Paths in the tarball.
 * @param {(file: string) => string | undefined} readFile
 * @returns {number}
 */
export function gzippedBytes(files, readFile) {
  return files.reduce(
    (total, file) => total + gzipSync(readFile(file) ?? "").length,
    0,
  );
}

/**
 * The message for a root file the tarball lacks. A file the bundle build
 * writes says which command makes it.
 *
 * @param {string} file
 * @param {readonly string[]} extraRootFiles
 * @param {string} writer The build that writes the extra file.
 * @returns {string}
 */
function missingRootFile(file, extraRootFiles, writer) {
  const hint = extraRootFiles.includes(file)
    ? ` (the ${writer} writes it: run pnpm run build:sdk)`
    : "";
  return `${file}: missing from the tarball${hint}`;
}

/**
 * The size problems of one package: a package with no bundle is measured as a
 * whole, one with a bundle in two parts, each file gzipped alone, so a bundle
 * that slips into the ordinary modules still shows in the rest. A bundle near
 * its ceiling adds a warning.
 *
 * @param {{
 *   paths: string[],
 *   bundle: import("../bundleSettings.mjs").BundleSettings | undefined,
 *   extraRootFiles: string[],
 *   size: number,
 *   ceiling: number,
 *   bundleCeiling?: number,
 *   readFile: (file: string) => string | undefined,
 *   warnings: string[],
 * }} input
 * @returns {string[]}
 */
function sizeProblems({
  paths,
  bundle,
  extraRootFiles,
  size,
  ceiling,
  bundleCeiling,
  readFile,
  warnings,
}) {
  if (bundle === undefined) {
    return size > ceiling
      ? [`size: ${size} bytes is over the ceiling of ${ceiling}`]
      : [];
  }
  const inBundle = (/** @type {string} */ file) =>
    isBundleFile(file, bundle) || extraRootFiles.includes(file);
  const bundleBytes = gzippedBytes(paths.filter(inBundle), readFile);
  const restBytes = gzippedBytes(
    paths.filter((file) => !inBundle(file)),
    readFile,
  );
  const problems = [];
  if (restBytes > ceiling) {
    problems.push(
      `size: ${restBytes} bytes gzipped, not counting the bundle, is over the ceiling of ${ceiling}`,
    );
  }
  if (bundleBytes > (bundleCeiling ?? 0)) {
    problems.push(
      `bundle: ${bundleBytes} bytes gzipped is over the ceiling of ${bundleCeiling ?? 0}`,
    );
  }
  const thin = bundleHeadroomWarning(bundleBytes, bundleCeiling ?? 0);
  if (thin !== undefined) {
    warnings.push(thin);
  }
  return problems;
}

/**
 * Everything wrong with one package's tarball and manifest.
 *
 * @param {{
 *   manifest: Record<string, any>,
 *   listing: { size: number, unpackedSize?: number, files: { path: string }[] },
 *   ceiling: number,
 *   bundleCeiling?: number,
 *   readFile: (file: string) => string | undefined,
 *   sourceExists: (source: string) => boolean,
 *   copyOf?: (file: string) => string | undefined,
 *   warnings?: string[],
 * }} input `listing` is one element of `npm pack --dry-run --json`;
 *   `readFile` reads a packed file by its path in the tarball and
 *   `sourceExists` says whether a path relative to the package is a file.
 *   `warnings` is filled with what is worth saying and fails nothing.
 * @returns {string[]} One message for each problem, none when it is fine.
 */
export function checkPackage({
  manifest,
  listing,
  ceiling,
  bundleCeiling,
  readFile,
  sourceExists,
  copyOf,
  warnings = [],
}) {
  /** @type {string[]} */
  const problems = [];
  const bundle = bundleOf(manifest);
  const copiesIcons = iconSettingsOf(manifest) !== undefined;
  const extraRootFiles =
    bundle === undefined && !copiesIcons ? [] : [NOTICES_FILE];
  const dataFiles = DATA_FILES[manifest.name] ?? [];
  const paths = listing.files.map((file) => file.path.replaceAll("\\", "/"));
  for (const file of paths) {
    const reason = classifyFile(file, [...extraRootFiles, ...dataFiles]);
    if (reason !== undefined) {
      problems.push(reason);
    }
  }
  const present = new Set(paths);
  for (const required of [...ROOT_FILES, ...extraRootFiles]) {
    if (!present.has(required)) {
      problems.push(
        missingRootFile(
          required,
          extraRootFiles,
          bundle === undefined ? "build" : "bundle build",
        ),
      );
    }
  }
  for (const file of dataFiles) {
    if (!present.has(file)) {
      problems.push(
        `${file}: missing from the tarball (it is committed, generated from the package: run pnpm run tokens:update)`,
      );
    }
  }
  const targets = exportTargetsOf(manifest);
  for (const target of targets) {
    if (!present.has(target)) {
      problems.push(
        `${target}: named by exports or types, but not in the tarball`,
      );
    }
  }
  let prefix = "";
  try {
    prefix = sourcePrefixOf(manifest);
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  problems.push(
    ...buildProblems({
      paths,
      targets,
      readFile,
      sourceExists,
      bundle,
      prefix,
    }),
  );
  problems.push(...vendorProblems(paths, inlinedPackagesOf(manifest)));
  problems.push(
    ...sizeProblems({
      paths,
      bundle,
      extraRootFiles,
      size: listing.size,
      ceiling,
      bundleCeiling,
      readFile,
      warnings,
    }),
  );
  problems.push(...declarationBlockProblems(manifest, readFile));
  problems.push(...reactProblems({ manifest, paths, readFile }));
  problems.push(...languagePackProblems({ paths, readFile, copyOf }));
  const expectedFiles = [
    ...EXPECTED_FILES_FIELD,
    ...extraRootFiles,
    ...dataFiles,
  ];
  if (JSON.stringify(manifest.files) !== JSON.stringify(expectedFiles)) {
    problems.push(
      `files: must be ${JSON.stringify(expectedFiles)}, found ${JSON.stringify(manifest.files)}`,
    );
  }
  if (manifest.publishConfig?.access !== "public") {
    problems.push('publishConfig: must set "access" to "public"');
  }
  if (manifest.license !== EXPECTED_LICENCE) {
    problems.push(
      `license: must be "${EXPECTED_LICENCE}", found ${JSON.stringify(manifest.license)}`,
    );
  }
  problems.push(...metadataProblems(manifest));
  if ("main" in manifest) {
    problems.push("main: the packages are ESM only and set no main field");
  }
  return problems;
}

/**
 * Lists one package as npm would pack it.
 *
 * @param {string} folder The package folder.
 * @returns {{ size: number, unpackedSize: number, files: { path: string }[] }}
 */
function listPackage(folder) {
  const result = runNpm(["pack", "--dry-run", "--json", "--ignore-scripts"], {
    cwd: folder,
  });
  if (result.status !== 0) {
    throw new Error(`npm pack failed in ${folder}:\n${result.stderr}`);
  }
  return parsePackListing(result.stdout);
}

/** The text of a file, or `undefined` when it cannot be read. */
function readIfPresent(file) {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
}

/**
 * The files a `tar -tzf` listing names, as paths inside the package: the
 * `package/` prefix npm adds is dropped, and folders are left out.
 *
 * @param {string} listing
 * @returns {string[]}
 */
export function parseTarList(listing) {
  return listing
    .split(/\r?\n/)
    .filter((line) => line.startsWith("package/") && !line.endsWith("/"))
    .map((line) => line.slice("package/".length));
}

/**
 * Finds the one tarball of each package among file names.
 *
 * @param {string[]} fileNames
 * @param {readonly string[]} [folderNames] The package folder names, such as `core`.
 * @returns {Record<string, string>} Each folder name and its tarball's file name.
 * @throws {Error} When a package has none or more than one.
 */
export function findTarballs(fileNames, folderNames = PACKAGES) {
  /** @type {Record<string, string>} */
  const found = {};
  for (const name of folderNames) {
    const matches = fileNames.filter((file) =>
      new RegExp(`^mapcairn-${name}-\\d.*\\.tgz$`).test(file),
    );
    if (matches.length === 0) {
      throw new Error(`There is no tarball for ${name}.`);
    }
    if (matches.length > 1) {
      throw new Error(
        `There is more than one tarball for ${name}: ${matches.join(", ")}.`,
      );
    }
    found[name] = matches[0];
  }
  return found;
}

/**
 * Packs the SDK packages into `destination` and names each tarball.
 *
 * @param {string} destination An existing folder to write the tarballs to.
 * @param {string} [root] The repository root.
 * @returns {Record<string, string>} The file name of each package's tarball, by folder name.
 */
export function packTarballs(destination, root = REPO) {
  /** @type {Record<string, string>} */
  const tarballs = {};
  for (const name of PACKAGES) {
    tarballs[name] = packPackage(
      path.join(root, "packages", name),
      destination,
    );
  }
  return tarballs;
}

/**
 * Reads one file from inside a tarball with the system `tar`.
 *
 * @param {string} tarball
 * @param {string} file A path inside the package, such as `package.json`.
 * @returns {string | undefined} Undefined when the tarball has no such file.
 */
export function readTarballFile(tarball, file) {
  const result = spawnSync("tar", ["-xOzf", tarball, `package/${file}`], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return result.status === 0 ? result.stdout : undefined;
}

/**
 * Checks the tarballs in a folder, the very files that will be released.
 *
 * @param {string} folder Where the four tarballs are.
 * @param {string} [root] The repository root, for the sources the maps name.
 * @returns {ReturnType<typeof packResults>}
 */
export function packResultsFromTarballs(folder, root = REPO) {
  const tarballs = findTarballs(readdirSync(folder));
  return PACKAGES.map((folderName) => {
    const file = path.join(folder, tarballs[folderName]);
    const listed = spawnSync("tar", ["-tzf", file], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    if (listed.status !== 0) {
      throw new Error(`Could not list ${file}.`);
    }
    const manifest = JSON.parse(readTarballFile(file, "package.json") ?? "{}");
    const files = parseTarList(listed.stdout);
    const size = statSync(file).size;
    /** @type {string[]} */
    const warnings = [];
    return {
      warnings,
      name: String(manifest.name),
      files: files.length,
      size,
      unpackedSize: 0,
      problems: [
        ...sourceConditionProblems(manifest),
        ...checkPackage({
          warnings,
          manifest,
          listing: {
            size,
            unpackedSize: 0,
            files: files.map((p) => ({ path: p })),
          },
          ceiling: SIZE_CEILINGS[folderName] ?? 0,
          bundleCeiling: BUNDLE_CEILINGS[folderName],
          readFile: (inside) => readTarballFile(file, inside),
          copyOf:
            folderName === UMBRELLA
              ? (inside) =>
                  readTarballFile(path.join(folder, tarballs[CORE]), inside)
              : undefined,
          sourceExists: (source) =>
            existsSync(path.join(root, "packages", folderName, source)),
        }),
      ],
    };
  });
}

/**
 * Packs every SDK package as a dry run and checks each one.
 *
 * @param {string} [root] The repository root.
 * @returns {Array<{ name: string, files: number, size: number, unpackedSize: number, problems: string[], warnings: string[] }>} One entry for each package, in release order; `name` is the package name.
 */
export function packResults(root = REPO) {
  return PACKAGES.map((folderName) => {
    const folder = path.join(root, "packages", folderName);
    const manifest = JSON.parse(
      readFileSync(path.join(folder, "package.json"), "utf8"),
    );
    const listing = listPackage(folder);
    /** @type {string[]} */
    const warnings = [];
    return {
      warnings,
      name: String(manifest.name),
      files: listing.files.length,
      size: listing.size,
      unpackedSize: listing.unpackedSize,
      problems: checkPackage({
        warnings,
        manifest,
        listing,
        ceiling: SIZE_CEILINGS[folderName] ?? 0,
        bundleCeiling: BUNDLE_CEILINGS[folderName],
        readFile: (file) => readIfPresent(path.join(folder, file)),
        copyOf:
          folderName === UMBRELLA
            ? (file) => readIfPresent(path.join(root, "packages", CORE, file))
            : undefined,
        sourceExists: (source) => existsSync(path.join(folder, source)),
      }),
    };
  });
}

/**
 * Checks every SDK package and prints one line for each.
 *
 * @param {string} [root] The repository root.
 * @param {string | null} [tarballs] A folder of packed tarballs to check instead of a dry run.
 * @returns {boolean} Whether every package passed.
 */
export function runPackCheck(root = REPO, tarballs = null) {
  let passed = true;
  const results =
    tarballs === null
      ? packResults(root)
      : packResultsFromTarballs(tarballs, root);
  for (const result of results) {
    const summary = `${result.name}: ${result.files} files, ${result.size} bytes packed, ${result.unpackedSize} unpacked`;
    for (const warning of result.warnings) {
      // On GitHub Actions the annotation shows on the run, not only in its log.
      const prefix = process.env.GITHUB_ACTIONS === "true" ? "::warning::" : "";
      console.warn(`${prefix}${result.name}: ${warning}`);
    }
    if (result.problems.length === 0) {
      console.log(`ok   ${summary}`);
      continue;
    }
    passed = false;
    console.error(`FAIL ${summary}`);
    for (const problem of result.problems) {
      console.error(`       ${problem}`);
    }
  }
  return passed;
}

if (isEntryPoint(import.meta.url)) {
  try {
    const flag = process.argv.indexOf("--tarballs");
    const folder = flag === -1 ? null : process.argv[flag + 1];
    process.exitCode = runPackCheck(REPO, folder ?? null) ? 0 : 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
