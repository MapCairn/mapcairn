// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isEntryPoint } from "./entryPoint.mjs";
import { checkSdkLicences } from "./sdkLicences.mjs";
import { SDK_PACKAGES } from "./sdkPackages.mjs";

const require = createRequire(import.meta.url);

/**
 * Parses a script. The parser is loaded on first use, so the release scripts
 * that import this module through the pack check still load in a job that has
 * installed nothing (`releaseUninstalled.test.ts`).
 *
 * @param {string} source
 * @param {import("@swc/core").ParseOptions} options
 */
function parseSync(source, options) {
  /** @type {typeof import("@swc/core")} */
  const swc = require("@swc/core");
  return swc.parseSync(source, options);
}

/**
 * The folders whose files must carry no React, relative to `packages`: the
 * source of the map, the umbrella and the adapter, the map's browser fixture,
 * which is built from that source and would break with it, and the whole
 * reference host (its source, Worker, build configuration, scripts and
 * browser specs). Core and theme never had any.
 */
export const NO_REACT_SOURCE_FOLDERS = Object.freeze([
  "map/src",
  "map/e2e",
  "sdk/src",
  "adapter-maplibre/src",
  "web",
]);

/** The packages, by folder, whose manifests are read: the SDK packages and the reference host. */
export const NO_REACT_MANIFEST_PACKAGES = Object.freeze([
  ...SDK_PACKAGES,
  "web",
]);

/** The manifest fields that name a package npm installs, or one a host must bring. */
export const DEPENDENCY_FIELDS = Object.freeze([
  "dependencies",
  "peerDependencies",
  "peerDependenciesMeta",
  "optionalDependencies",
  "devDependencies",
]);

/** The packages that exist only for React or for React Router, and so have no place once the interface is not React. */
export const REACT_ONLY_PACKAGES = Object.freeze(
  new Set([
    "react",
    "react-dom",
    "@types/react",
    "@types/react-dom",
    "@phosphor-icons/react",
    "@testing-library/react",
    "@vitejs/plugin-react",
    "react-router",
    "@react-router/dev",
  ]),
);

/** An import specifier that reaches React or a package built for it: the package or one of its subpaths. */
const REACT_SPECIFIER =
  /^(react|react-dom|react-router|@react-router\/[^/]+|@vitejs\/plugin-react|@testing-library\/react|@phosphor-icons\/react)(\/|$)/;

/** A file that is test code, which the scan leaves out. */
const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;

/** The files the scan reads as source. */
const SOURCE_FILE = /\.[cm]?[jt]sx?$/;

/** The folders of built or installed files, which the scan does not enter. */
const GENERATED_FOLDER =
  /^(dist|node_modules|test-results|playwright-report|\.react-router)$/;

/** @typedef {Record<string, unknown> & { type?: string }} Node */

/**
 * @param {unknown} value
 * @returns {value is Node}
 */
function isNode(value) {
  return typeof value === "object" && value !== null;
}

/**
 * @param {Node} node
 * @returns {Generator<Node>}
 */
function* walk(node) {
  yield node;
  for (const value of Object.values(node)) {
    const found = Array.isArray(value) ? value : [value];
    for (const child of found.filter(isNode)) {
      yield* walk(child);
    }
  }
}

/**
 * @param {unknown} node
 * @returns {string | null} The text of a string literal, otherwise null.
 */
function literalText(node) {
  return isNode(node) && node.type === "StringLiteral"
    ? String(node.value)
    : null;
}

/**
 * @param {Node} node
 * @returns {string | null} The module a `require(...)` or `import(...)` call names, or null when the node is neither.
 */
function calledModule(node) {
  const callee = isNode(node.callee) ? node.callee : null;
  if (node.type !== "CallExpression" || callee === null) {
    return null;
  }
  const isImport = callee.type === "Import";
  const isRequire = callee.type === "Identifier" && callee.value === "require";
  if (!isImport && !isRequire) {
    return null;
  }
  const first = Array.isArray(node.arguments) ? node.arguments[0] : null;
  return isNode(first) ? literalText(first.expression) : null;
}

/**
 * @param {Node} node
 * @returns {string | null} The module a static `import` or `export ... from` names, or null when the node is neither.
 */
function declaredModule(node) {
  const declares =
    node.type === "ImportDeclaration" ||
    node.type === "ExportNamedDeclaration" ||
    node.type === "ExportAllDeclaration";
  return declares ? literalText(node.source) : null;
}

/**
 * @param {Node} node
 * @returns {string | null} The module an `import x = require("...")` or an `import("...")` type names, or null when the node is neither.
 */
function typedModule(node) {
  if (node.type === "TsImportType") {
    return literalText(node.argument);
  }
  const reference = isNode(node.moduleRef) ? node.moduleRef : null;
  if (
    node.type === "TsImportEqualsDeclaration" &&
    reference?.type === "TsExternalModuleReference"
  ) {
    return literalText(reference.expression);
  }
  return null;
}

/** A triple-slash directive that pulls in the types of a package: `/// <reference types="react" />`. */
const TYPES_REFERENCE =
  /^\s*\/\/\/\s*<reference\s+types\s*=\s*["']([^"']+)["']/gm;

/**
 * @param {string} source
 * @returns {string[]} The packages a file's triple-slash `types` references name.
 */
function referencedTypes(source) {
  return [...source.matchAll(TYPES_REFERENCE)].flatMap((match) =>
    match[1] === undefined ? [] : [match[1]],
  );
}

/**
 * The React modules a file imports, once for each import. It reads the syntax
 * tree, so a name in a comment or in a string that is not an import does not
 * count. Static imports, `export ... from`, `import()` (as a call and as a
 * type), `require()`, `import x = require()` and a triple-slash
 * `/// <reference types="..." />` are all read.
 *
 * @param {string} source The text of a TypeScript or JavaScript file, with or without JSX.
 * @returns {string[]} The module specifiers, such as `react` or `react-dom/client`.
 */
export function reactImportsIn(source) {
  const module = /** @type {Node} */ (
    /** @type {unknown} */ (
      parseSync(source, { syntax: "typescript", tsx: true })
    )
  );
  const found = [];
  for (const node of walk(module)) {
    const specifier =
      declaredModule(node) ?? calledModule(node) ?? typedModule(node);
    if (specifier !== null && REACT_SPECIFIER.test(specifier)) {
      found.push(specifier);
    }
  }
  return [
    ...found,
    ...referencedTypes(source).filter((name) => REACT_SPECIFIER.test(name)),
  ];
}

/** What `reactInBuiltFile` reports for a file it could not parse, which it could not judge. */
export const UNREADABLE_SCRIPT = "could not be read as a script";

/**
 * The marks a bundled copy of React leaves in a built script, whose import
 * is gone: the symbol of its elements, and the internals object that
 * `react-dom` reads from it. Each is a pattern and what the report calls it
 * (a function of the match).
 */
const REACT_BUNDLE_MARKS = [
  {
    pattern: /Symbol\.for\(["'](react\.(?:transitional\.)?element)["']\)/,
    label: (/** @type {RegExpExecArray} */ match) => String(match[1]),
  },
  {
    pattern: /__(?:SECRET|CLIENT)_INTERNALS_DO_NOT_USE_OR/,
    label: () => "its internals",
  },
];

/**
 * What a built script holds of React: an import of it or of a package built
 * for it, and the marks a bundled copy leaves when no import is left. Words
 * in text, such as `reactive-element` or a comment, are not React.
 *
 * @param {string} source The text of a script from a package's `dist`.
 * @returns {string[]} A specifier such as `react`, or `a bundled copy of React (...)`.
 */
export function reactInBuiltFile(source) {
  try {
    return reactFoundIn(source);
  } catch {
    return [UNREADABLE_SCRIPT];
  }
}

/**
 * @param {string} source The text of a script or declaration file.
 * @returns {string[]} What `reactInBuiltFile` reports, but throws on text that does not parse.
 */
function reactFoundIn(source) {
  const marks = REACT_BUNDLE_MARKS.flatMap(({ pattern, label }) => {
    const found = pattern.exec(source);
    return found === null ? [] : [`a bundled copy of React (${label(found)})`];
  });
  return [...reactImportsIn(source), ...marks];
}

/**
 * @param {Record<string, unknown>} manifest A parsed `package.json`.
 * @returns {string[]} The entries that name a React-only package, worded `field: name`.
 */
export function reactManifestEntries(manifest) {
  return DEPENDENCY_FIELDS.flatMap((field) => {
    const entries = manifest[field];
    if (!isNode(entries)) {
      return [];
    }
    return Object.keys(entries)
      .filter((name) => REACT_ONLY_PACKAGES.has(name))
      .map((name) => `${field}: ${name}`);
  });
}

/**
 * @param {string} folder
 * @param {string} [below] The path inside `folder` being read.
 * @returns {string[]} Every source file under `folder` that is not test code, relative to it.
 */
function sourceFilesIn(folder, below = "") {
  return readdirSync(path.join(folder, below), { withFileTypes: true }).flatMap(
    (entry) => {
      const relative = path.join(below, entry.name);
      if (entry.isDirectory()) {
        return GENERATED_FOLDER.test(entry.name)
          ? []
          : sourceFilesIn(folder, relative);
      }
      return SOURCE_FILE.test(entry.name) && !TEST_FILE.test(entry.name)
        ? [relative.split(path.sep).join("/")]
        : [];
    },
  );
}

/**
 * @typedef {object} ReactOffenders What the repository still has of React in the SDK packages and the reference host.
 * @property {string[]} imports Source files that import React or React Router, worded `package/src/file: module`.
 * @property {string[]} manifests Manifest entries that name a React-only package, worded `package: field: name`.
 */

/**
 * Scans the SDK packages and the reference host for React, in source and in manifests.
 *
 * @param {string} repo The root of the repository.
 * @param {readonly string[]} [manifestPackages] The packages whose manifests are read, by folder; the SDK packages and the host by default.
 * @returns {ReactOffenders}
 */
export function findReactOffenders(
  repo,
  manifestPackages = NO_REACT_MANIFEST_PACKAGES,
) {
  const imports = NO_REACT_SOURCE_FOLDERS.flatMap((below) => {
    const folder = path.join(repo, "packages", below);
    return sourceFilesIn(folder).flatMap((file) =>
      reactImportsIn(readFileSync(path.join(folder, file), "utf8")).map(
        (specifier) => `${below}/${file}: ${specifier}`,
      ),
    );
  });
  const manifests = manifestPackages.flatMap((name) => {
    const manifest = JSON.parse(
      readFileSync(path.join(repo, "packages", name, "package.json"), "utf8"),
    );
    return reactManifestEntries(manifest).map((entry) => `${name}: ${entry}`);
  });
  return { imports, manifests };
}

/**
 * The React-only packages an install of the SDK packages brings: the ones the
 * production dependencies reach, and the required peers of those, as the
 * licence check walks them. A peer an SDK package declares for its host is
 * not walked (the manifest check reads it).
 *
 * @param {{ lockfile: { packages: Record<string, any> }, manifests: Record<string, any> }} input The parsed `package-lock.json`, and the parsed manifest of each SDK package by workspace path (`packages/map`).
 * @returns {string[]} The names, once each.
 */
export function findReactInProductionTree({ lockfile, manifests }) {
  const { reached } = checkSdkLicences({
    lockfile,
    manifests,
    allowlist: { licences: {}, packages: {} },
  });
  return reached.filter((name) => REACT_ONLY_PACKAGES.has(name));
}

/**
 * @param {string} repo The root of the repository.
 * @returns {string[]} What {@link findReactInProductionTree} finds in its lockfile.
 */
function reactInTreeOf(repo) {
  const manifests = Object.fromEntries(
    SDK_PACKAGES.map((name) => [
      `packages/${name}`,
      JSON.parse(
        readFileSync(path.join(repo, "packages", name, "package.json"), "utf8"),
      ),
    ]),
  );
  const lockfile = JSON.parse(
    readFileSync(path.join(repo, "package-lock.json"), "utf8"),
  );
  return findReactInProductionTree({ lockfile, manifests });
}

/**
 * Reports what {@link findReactOffenders} finds, for `npm run noreact:check`.
 *
 * @param {string} [repo] The root of the repository; the one this file is in by default.
 * @param {(message: string) => void} [log] Receives the success line.
 * @param {(message: string) => void} [error] Receives the report of a failure.
 * @returns {number} The exit code: 0 when the SDK packages and the host carry no React, otherwise 1.
 */
export function main(
  repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
  log = console.log,
  error = console.error,
) {
  const { imports, manifests } = findReactOffenders(repo);
  const reports = [
    ...imports,
    ...manifests,
    ...reactInTreeOf(repo).map((name) => `dependency tree: ${name}`),
  ];
  if (reports.length > 0) {
    error(`noreact: ${reports.length} problem(s)\n${reports.join("\n")}`);
    return 1;
  }
  log(
    "noreact: no React in the SDK packages' or the host's source or manifests, nor in what the SDK packages install",
  );
  return 0;
}

if (isEntryPoint(import.meta.url)) {
  process.exit(main());
}
