// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Writes a `pnpm-lock.yaml` and the installed manifests that go with it, for the
 * lint tests that describe a dependency tree in the shape of an npm lockfile.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { stringify } from "yaml";

/**
 * A package in the npm lockfile shape the lint tests describe their trees in.
 *
 * @typedef {object} NpmEntry
 * @property {string} [name]
 * @property {string} [version]
 * @property {unknown} [license]
 * @property {boolean} [link]
 * @property {boolean} [nonRegistry]
 * @property {string} [resolved]
 * @property {Record<string, string>} [dependencies]
 * @property {Record<string, string>} [devDependencies]
 * @property {Record<string, string>} [optionalDependencies]
 * @property {Record<string, string>} [peerDependencies]
 * @property {Record<string, { optional?: boolean }>} [peerDependenciesMeta]
 */

const NODE_MODULES = "node_modules/";
const STORE = "node_modules/.pnpm";
const PLACEHOLDER_INTEGRITY = "sha512-fixture";
const PLACEHOLDER_TARBALL = "https://registry.invalid/fixture.tgz";
const DEFAULT_VERSION = "0.0.0";

/**
 * @param {string} key An npm `node_modules/...` key.
 * @returns {string} The name the last `node_modules` folder holds.
 */
function tailOf(key) {
  return key.slice(key.lastIndexOf(NODE_MODULES) + NODE_MODULES.length);
}

/**
 * The key a dependency resolves to when required from a location, found the
 * way Node does: the location's own `node_modules`, then each parent's.
 *
 * @param {Record<string, NpmEntry>} packages
 * @param {string} from Key of the requiring package (`""` is the root).
 * @param {string} name
 * @returns {string | undefined}
 */
function resolveNpm(packages, from, name) {
  let base = from;
  for (;;) {
    const key =
      base === "" ? `${NODE_MODULES}${name}` : `${base}/${NODE_MODULES}${name}`;
    if (packages[key] !== undefined) {
      return key;
    }
    if (base === "") {
      return undefined;
    }
    const nested = base.lastIndexOf(`/${NODE_MODULES}`);
    base = nested === -1 ? "" : base.slice(0, nested);
  }
}

/**
 * Gives each entry of an npm-shaped table the `resolvedDependencies` that
 * `readLockfile` gives an entry, found by Node's lookup, for a test that hands
 * the table to the walker directly.
 *
 * @param {Record<string, NpmEntry>} packages
 * @returns {Record<string, any>}
 */
export function withResolvedDependencies(packages) {
  const names = new Set(
    Object.keys(packages)
      .filter((key) => key.includes(NODE_MODULES))
      .map(tailOf),
  );
  return Object.fromEntries(
    Object.entries(packages).map(([key, entry]) => {
      if (key === "" || entry.link) {
        return [key, entry];
      }
      /** @type {Record<string, string>} */
      const resolvedDependencies = {};
      for (const name of names) {
        const target = resolveNpm(packages, key, name);
        if (target !== undefined) {
          resolvedDependencies[name] = target;
        }
      }
      return [key, { ...entry, resolvedDependencies }];
    }),
  );
}

/**
 * A snapshot for each installed entry. Two entries with the same name and
 * version get distinct versions (`+dup1`), so each keeps its own licence.
 *
 * @param {Record<string, NpmEntry>} packages
 * @returns {Map<string, { name: string, version: string, id: string }>}
 */
function snapshotsOf(packages) {
  /** @type {Map<string, { name: string, version: string, id: string }>} */
  const snapshots = new Map();
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const [key, entry] of Object.entries(packages)) {
    if (!key.startsWith(NODE_MODULES) || entry.link) {
      continue;
    }
    const name = entry.name ?? tailOf(key);
    const base = `${name}@${entry.version ?? DEFAULT_VERSION}`;
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    const version = `${entry.version ?? DEFAULT_VERSION}${seen === 0 ? "" : `+dup${seen}`}`;
    snapshots.set(key, { name, version, id: `${name}@${version}` });
  }
  return snapshots;
}

/**
 * The folder pnpm installs a snapshot into, below `node_modules/.pnpm`.
 *
 * @param {{ name: string, version: string }} snapshot
 * @returns {string}
 */
function storeFolder({ name, version }) {
  return `${name.replaceAll("/", "+")}@${version}`;
}

/**
 * Writes `packages` as a `pnpm-lock.yaml` in `root`, each workspace folder's
 * `package.json` when there is none, and each installed package's licence as a
 * manifest in `node_modules/.pnpm`, as an install would leave them. A
 * dependency resolves the way Node resolves it in the npm-shaped tree.
 *
 * @param {string} root
 * @param {Record<string, NpmEntry>} packages
 */
export function writePnpmLock(root, packages) {
  const snapshots = snapshotsOf(packages);

  /**
   * The resolved version a dependency is locked at, or undefined when the tree
   * does not hold it. `base` is the folder a `link:` value is relative to.
   *
   * @param {string} from
   * @param {string} name
   * @param {string} base
   * @returns {string | undefined}
   */
  const locked = (from, name, base) => {
    const target = resolveNpm(packages, from, name);
    if (target === undefined) {
      return undefined;
    }
    const entry = packages[target];
    if (entry.link) {
      return `link:${path.posix.relative(base, entry.resolved ?? "")}`;
    }
    const snapshot = snapshots.get(target);
    return snapshot?.name === tailOf(target) ? snapshot?.version : snapshot?.id;
  };

  /**
   * @param {string} from
   * @param {Record<string, string> | undefined} specifiers
   * @param {string} base
   * @returns {Record<string, { specifier: string, version: string }> | undefined}
   */
  const importerField = (from, specifiers, base) => {
    const found = Object.entries(specifiers ?? {})
      .map(([name, specifier]) => [name, specifier, locked(from, name, base)])
      .filter(([, , version]) => version !== undefined)
      .map(([name, specifier, version]) => [name, { specifier, version }]);
    return found.length === 0 ? undefined : Object.fromEntries(found);
  };

  /**
   * @param {string} from
   * @param {readonly string[]} names
   * @returns {Record<string, string> | undefined}
   */
  const snapshotField = (from, names) => {
    const found = names
      .map((name) => [name, locked(from, name, ".")])
      .filter(([, version]) => version !== undefined);
    return found.length === 0 ? undefined : Object.fromEntries(found);
  };

  /** @type {Record<string, unknown>} */
  const importers = { ".": {} };
  /** @type {Record<string, unknown>} */
  const lockedPackages = {};
  /** @type {Record<string, unknown>} */
  const lockedSnapshots = {};

  for (const [key, entry] of Object.entries(packages)) {
    if (key === "" || key.startsWith(NODE_MODULES)) {
      continue;
    }
    importers[key] = {
      dependencies: importerField(
        key,
        { ...entry.peerDependencies, ...entry.dependencies },
        key,
      ),
      devDependencies: importerField(key, entry.devDependencies, key),
      optionalDependencies: importerField(key, entry.optionalDependencies, key),
    };
    const manifest = path.join(root, key, "package.json");
    if (!existsSync(manifest)) {
      mkdirSync(path.dirname(manifest), { recursive: true });
      writeFileSync(manifest, JSON.stringify(entry));
    }
  }

  for (const [key, snapshot] of snapshots) {
    const entry = packages[key];
    const optional = Object.keys(entry.optionalDependencies ?? {});
    const required = [
      ...Object.keys(entry.dependencies ?? {}),
      ...Object.keys(entry.peerDependencies ?? {}),
    ].filter((name) => !optional.includes(name));
    lockedPackages[snapshot.id] = {
      resolution: entry.nonRegistry
        ? { tarball: PLACEHOLDER_TARBALL }
        : { integrity: PLACEHOLDER_INTEGRITY },
      peerDependencies: entry.peerDependencies,
      peerDependenciesMeta: entry.peerDependenciesMeta,
    };
    lockedSnapshots[snapshot.id] = {
      dependencies: snapshotField(key, required),
      optionalDependencies: snapshotField(key, optional),
    };
    if (entry.license !== undefined) {
      const folder = path.join(
        root,
        STORE,
        storeFolder(snapshot),
        NODE_MODULES,
        snapshot.name,
      );
      mkdirSync(folder, { recursive: true });
      writeFileSync(
        path.join(folder, "package.json"),
        JSON.stringify({
          name: snapshot.name,
          version: snapshot.version,
          license: entry.license,
        }),
      );
    }
  }

  const text = stringify({
    lockfileVersion: "9.0",
    importers,
    packages: lockedPackages,
    snapshots: lockedSnapshots,
  });
  writeFileSync(path.join(root, "pnpm-lock.yaml"), text);
}
