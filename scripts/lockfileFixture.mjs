// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Writes a `bun.lock` and the installed manifests that go with it, for the
 * lint tests that describe a dependency tree in the shape of an npm lockfile.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * A package in the npm lockfile shape the lint tests describe their trees in.
 *
 * @typedef {object} NpmEntry
 * @property {string} [name]
 * @property {string} [version]
 * @property {unknown} [license]
 * @property {boolean} [link]
 * @property {string} [resolved]
 * @property {Record<string, string>} [dependencies]
 * @property {Record<string, string>} [optionalDependencies]
 * @property {Record<string, string>} [peerDependencies]
 * @property {Record<string, { optional?: boolean }>} [peerDependenciesMeta]
 */

const NODE_MODULES = "node_modules/";

/**
 * The `bun.lock` key of an npm `node_modules/...` path: `a/b` for a nested copy.
 *
 * @param {string} installPath
 * @returns {string}
 */
function keyOf(installPath) {
  return installPath
    .split(NODE_MODULES)
    .filter(Boolean)
    .join("")
    .replace(/\/$/, "");
}

/**
 * @param {NpmEntry} entry
 * @returns {Record<string, unknown>}
 */
function dependencyFields(entry) {
  /** @type {Record<string, unknown>} */
  const fields = {};
  for (const field of /** @type {const} */ ([
    "dependencies",
    "optionalDependencies",
    "peerDependencies",
  ])) {
    if (entry[field] !== undefined) {
      fields[field] = entry[field];
    }
  }
  const optional = Object.entries(entry.peerDependenciesMeta ?? {})
    .filter(([, meta]) => meta.optional)
    .map(([name]) => name);
  if (optional.length > 0) {
    fields.optionalPeers = optional;
  }
  return fields;
}

/**
 * Writes `packages` as a `bun.lock` in `root`, and each installed package's
 * licence as a `node_modules/.../package.json`, as an install would leave them.
 * The text has bun's trailing commas.
 *
 * @param {string} root
 * @param {Record<string, NpmEntry>} packages
 */
export function writeBunLock(root, packages) {
  /** @type {Record<string, unknown>} */
  const workspaces = { "": { name: "root" } };
  /** @type {Record<string, unknown>} */
  const locked = {};
  for (const [key, entry] of Object.entries(packages)) {
    if (key === "") {
      continue;
    }
    if (!key.startsWith(NODE_MODULES)) {
      workspaces[key] = {
        name: entry.name,
        version: entry.version,
        ...dependencyFields(entry),
      };
      continue;
    }
    const name = key.slice(key.lastIndexOf(NODE_MODULES) + NODE_MODULES.length);
    if (entry.link) {
      locked[keyOf(key)] = [`${name}@workspace:${entry.resolved}`];
      continue;
    }
    locked[keyOf(key)] = [
      `${entry.name ?? name}@${entry.version ?? "0.0.0"}`,
      "",
      dependencyFields(entry),
      "",
    ];
    if (typeof entry.license === "string") {
      const folder = path.join(root, key);
      mkdirSync(folder, { recursive: true });
      writeFileSync(
        path.join(folder, "package.json"),
        JSON.stringify({
          name: entry.name ?? name,
          version: entry.version ?? "0.0.0",
          license: entry.license,
        }),
      );
    }
  }
  const text = JSON.stringify(
    { lockfileVersion: 1, workspaces, packages: locked },
    null,
    2,
  ).replace(/\n(\s*)([}\]])/g, ",\n$1$2");
  writeFileSync(path.join(root, "bun.lock"), `${text}\n`);
}
