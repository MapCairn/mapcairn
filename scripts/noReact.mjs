// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync } from "@swc/core";
import { isEntryPoint } from "./entryPoint.mjs";
import { SDK_PACKAGES } from "./sdkPackages.mjs";

/**
 * The folders whose files must carry no React, relative to `packages`: the
 * source of the map, the umbrella and the adapter, and the map's browser
 * fixture, which is built from that source and would break with it. Core and
 * theme never had any.
 */
export const NO_REACT_SOURCE_FOLDERS = Object.freeze([
  "map/src",
  "map/e2e",
  "sdk/src",
  "adapter-maplibre/src",
]);

/** The manifest fields that name a package npm installs, or one a host must bring. */
export const DEPENDENCY_FIELDS = Object.freeze([
  "dependencies",
  "peerDependencies",
  "peerDependenciesMeta",
  "optionalDependencies",
  "devDependencies",
]);

/** The packages that exist only for React, and so have no place once the interface is not React. */
export const REACT_ONLY_PACKAGES = Object.freeze(
  new Set([
    "react",
    "react-dom",
    "@types/react",
    "@types/react-dom",
    "@phosphor-icons/react",
    "@testing-library/react",
    "@vitejs/plugin-react",
  ]),
);

/**
 * The one manifest entry that may name a React-only package, worded
 * `package: field: name`. The umbrella's `./browser/react-jsx` entry augments
 * the types of `react` so a React project can write `<mapcairn-map>` in JSX,
 * and its build and typecheck need those types installed. It is a development
 * dependency, never shipped, and the umbrella imports nothing from React.
 */
export const ALLOWED_MANIFEST_ENTRIES = Object.freeze([
  "sdk: devDependencies: @types/react",
]);

/**
 * The one source file that may name `react`, worded `folder/file: module`. The
 * umbrella's `./browser/react-jsx` entry adds `mapcairn-map` to the JSX types
 * of `react`, so it names them in type positions only; nothing it writes runs.
 * Another file, or another React module in this one, is still reported.
 */
export const ALLOWED_IMPORT_ENTRIES = Object.freeze([
  "sdk/src/browser/reactJsx.ts: react",
]);

/** An import specifier that reaches React or a package built for it: the package or one of its subpaths. */
const REACT_SPECIFIER = /^(react|react-dom|@phosphor-icons\/react)(\/|$)/;

/** A file that is test code, which the scan leaves out. */
const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;

/** The files the scan reads as source. */
const SOURCE_FILE = /\.[cm]?[jt]sx?$/;

/** The folders of built or installed files, which the scan does not enter. */
const GENERATED_FOLDER = /^(dist|node_modules|test-results)$/;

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
 * @typedef {object} ReactOffenders What the repository still has of React in the SDK packages.
 * @property {string[]} imports Source files that import React, worded `package/src/file: module`.
 * @property {string[]} manifests Manifest entries that name a React-only package, worded `package: field: name`.
 */

/**
 * Scans the SDK packages for React, in source and in manifests.
 *
 * @param {string} repo The root of the repository.
 * @param {readonly string[]} [manifestPackages] The packages whose manifests are read, by folder; the SDK packages by default.
 * @returns {ReactOffenders}
 */
export function findReactOffenders(repo, manifestPackages = SDK_PACKAGES) {
  const imports = NO_REACT_SOURCE_FOLDERS.flatMap((below) => {
    const folder = path.join(repo, "packages", below);
    return sourceFilesIn(folder).flatMap((file) =>
      reactImportsIn(readFileSync(path.join(folder, file), "utf8"))
        .map((specifier) => `${below}/${file}: ${specifier}`)
        .filter((entry) => !ALLOWED_IMPORT_ENTRIES.includes(entry)),
    );
  });
  const manifests = manifestPackages.flatMap((name) => {
    const manifest = JSON.parse(
      readFileSync(path.join(repo, "packages", name, "package.json"), "utf8"),
    );
    return reactManifestEntries(manifest)
      .map((entry) => `${name}: ${entry}`)
      .filter((entry) => !ALLOWED_MANIFEST_ENTRIES.includes(entry));
  });
  return { imports, manifests };
}

/**
 * Reports what {@link findReactOffenders} finds, for `npm run noreact:check`.
 *
 * @param {string} [repo] The root of the repository; the one this file is in by default.
 * @param {(message: string) => void} [log] Receives the success line.
 * @param {(message: string) => void} [error] Receives the report of a failure.
 * @returns {number} The exit code: 0 when the SDK packages carry no React, otherwise 1.
 */
export function main(
  repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
  log = console.log,
  error = console.error,
) {
  const { imports, manifests } = findReactOffenders(repo);
  const reports = [...imports, ...manifests];
  if (reports.length > 0) {
    error(`noreact: ${reports.length} problem(s)\n${reports.join("\n")}`);
    return 1;
  }
  log("noreact: no React in the SDK packages' source or manifests");
  return 0;
}

if (isEntryPoint(import.meta.url)) {
  process.exit(main());
}
