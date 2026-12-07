// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Reads the repository's `bun.lock` for the scripts that walk the dependency
 * tree (the SDK licence check, the React check and the consumer check).
 *
 * `bun.lock` is JSON with trailing commas and no licence field. This turns it
 * into the table those scripts already read, the `packages` table of an npm
 * lockfile: workspace folders, links to them, and `node_modules/...` entries
 * with their versions and dependency maps. A licence comes from the installed
 * package's manifest, so an install has to come first.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

/** The lockfile at the repository root. */
export const LOCKFILE = "bun.lock";

/**
 * Parses the JSON that `bun.lock` holds, trailing commas included.
 *
 * @param {string} text The file's text.
 * @returns {any}
 */
export function parseBunLock(text) {
  let output = "";
  let inString = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      output += char;
      if (char === "\\") {
        index += 1;
        output += text[index];
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    if (char === '"') {
      inString = true;
    }
    if (char === ",") {
      const next = text.slice(index + 1).match(/^\s*([}\]])/);
      if (next !== null) {
        continue;
      }
    }
    output += char;
  }
  return JSON.parse(output);
}

/**
 * Splits a hoisted lockfile key, `parent/child`, into package names. A scoped
 * name keeps its slash: `@a/b/@c/d` is `@a/b` and `@c/d`.
 *
 * @param {string} key
 * @returns {string[]}
 */
function namesOfKey(key) {
  const parts = key.split("/");
  const names = [];
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    if (part.startsWith("@") && index + 1 < parts.length) {
      names.push(`${part}/${parts[index + 1]}`);
      index += 1;
    } else {
      names.push(part);
    }
  }
  return names;
}

/**
 * The `node_modules` path of a lockfile key. A key that starts with the name
 * of a workspace package sits under that workspace's folder.
 *
 * @param {string} key
 * @param {Map<string, string>} [workspaceFolders] Workspace folders by package name.
 * @returns {string}
 */
function installPath(key, workspaceFolders = new Map()) {
  const [first, ...rest] = namesOfKey(key);
  const folder = workspaceFolders.get(first);
  if (folder !== undefined && rest.length > 0) {
    return `${folder}/${rest.map((name) => `node_modules/${name}`).join("/")}`;
  }
  return namesOfKey(key)
    .map((name) => `node_modules/${name}`)
    .join("/");
}

/**
 * The name and version in an identifier such as `a@1.0.0`, `@s/a@1.0.0` or the
 * alias `a@npm:real@1.0.0`, which names the package it installs.
 *
 * @param {string} identifier
 * @returns {{ name: string, version: string }}
 */
function splitIdentifier(identifier) {
  const at = identifier.lastIndexOf("@");
  const version = identifier.slice(at + 1);
  const left = identifier.slice(0, at);
  const alias = left.indexOf("@npm:");
  const name = alias === -1 ? left : left.slice(alias + "@npm:".length);
  return { name, version };
}

/**
 * @param {unknown} value
 * @returns {boolean} Whether it is a plain object.
 */
function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Whether an identifier names a version from the npm registry: `a@1.0.0`, or an
 * alias `a@npm:real@1.0.0`. A git, GitHub, tarball, file or link source is not.
 *
 * @param {string} identifier
 * @returns {boolean}
 */
function isRegistryIdentifier(identifier) {
  const source = identifier.slice(identifier.indexOf("@", 1) + 1);
  return !/^(?:github:|git\+|git:|https?:|file:|link:|[\w.-]+\/[\w.-]+#)/.test(
    source,
  );
}

/**
 * Dependency fields in the shape of an npm lockfile entry, for a lockfile
 * entry or a workspace.
 *
 * @param {Record<string, any>} source
 * @returns {Record<string, any>}
 */
function dependencyFields(source) {
  /** @type {Record<string, any>} */
  const fields = {};
  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ]) {
    if (source[field] !== undefined) {
      fields[field] = source[field];
    }
  }
  if (source.optionalPeers !== undefined) {
    fields.peerDependenciesMeta = Object.fromEntries(
      source.optionalPeers.map((/** @type {string} */ name) => [
        name,
        { optional: true },
      ]),
    );
  }
  return fields;
}

/**
 * Turns a parsed `bun.lock` into the `packages` table of an npm lockfile.
 *
 * @param {Record<string, any>} lock The parsed lockfile.
 * @param {(installPath: string) => { name?: unknown, version?: unknown, license?: unknown } | null} readManifest
 *   Reads an installed package's `package.json` by its `node_modules` path, or
 *   null when it is not installed.
 * @returns {Record<string, any>}
 */
export function packagesFromBunLock(lock, readManifest) {
  /** @type {Record<string, any>} */
  const packages = {};
  /** @type {Map<string, string>} */
  const workspaceFolders = new Map();
  for (const [folder, workspace] of Object.entries(lock.workspaces ?? {})) {
    if (folder !== "") {
      workspaceFolders.set(workspace.name, folder);
      packages[folder] = {
        name: workspace.name,
        version: workspace.version,
        ...dependencyFields(workspace),
      };
    }
  }
  for (const [key, entry] of Object.entries(lock.packages ?? {})) {
    const identifier = entry[0];
    const target = installPath(key, workspaceFolders);
    const workspace = identifier.split("@workspace:")[1];
    if (workspace !== undefined) {
      packages[target] = { link: true, resolved: workspace };
      continue;
    }
    const { name, version } = splitIdentifier(identifier);
    const meta = entry.slice(1, 3).find((part) => isObject(part)) ?? {};
    const manifest = readManifest(target);
    const installed =
      manifest?.name === name && manifest?.version === version
        ? manifest.license
        : undefined;
    packages[target] = {
      ...(name === namesOfKey(key).at(-1) ? {} : { name }),
      version,
      ...(isRegistryIdentifier(identifier) ? {} : { nonRegistry: true }),
      ...dependencyFields(meta),
      ...(typeof installed === "string" ? { license: installed } : {}),
    };
  }
  return packages;
}

/**
 * Reads a checkout's `bun.lock` as an npm-shaped lockfile, with each licence
 * from the installed `node_modules`.
 *
 * @param {string} root The repository root.
 * @returns {{ packages: Record<string, any> }}
 */
export function readLockfile(root) {
  const lock = parseBunLock(readFileSync(path.join(root, LOCKFILE), "utf8"));
  const readManifest = (/** @type {string} */ installed) => {
    try {
      return JSON.parse(
        readFileSync(path.join(root, installed, "package.json"), "utf8"),
      );
    } catch {
      return null;
    }
  };
  return { packages: packagesFromBunLock(lock, readManifest) };
}
