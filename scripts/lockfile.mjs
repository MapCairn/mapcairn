// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Reads the repository's `pnpm-lock.yaml` for the scripts that walk the
 * dependency tree (the SDK licence check, the React check and the consumer
 * check).
 *
 * `pnpm-lock.yaml` has no hoisted tree and no licence field. This turns it into
 * the table those scripts already read, the `packages` table of an npm
 * lockfile: workspace folders, links to them, and one entry for each installed
 * snapshot, with its version and dependency maps. Because nothing is hoisted,
 * every entry also carries `resolvedDependencies`, the key of the entry each of
 * its dependencies resolves to, so a walk follows the lockfile's own edges. A
 * licence comes from the installed package's manifest, so an install has to
 * come first.
 */
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { compareVersions, parseVersion } from "./release/semver.mjs";

/**
 * The `yaml` package is read when a lockfile is parsed, not when this file
 * loads: the release jobs that import the consumer check run in a checkout with
 * nothing installed. `lockedVersions` is what such a job calls, because it
 * needs no parser.
 */
const require = createRequire(import.meta.url);

/** The lockfile at the repository root. */
export const LOCKFILE = "pnpm-lock.yaml";

/** Where pnpm keeps each installed snapshot, below the repository root. */
const STORE = "node_modules/.pnpm";
/** The prefix of a lockfile version that points at a workspace folder. */
const LINK_PREFIX = "link:";
/** What pnpm puts between a store folder's version and its peer suffix. */
const PEER_SEPARATOR = "_";
/** The workspace that holds the repository's own dependencies. */
const ROOT_IMPORTER = ".";
const IMPORTER_FIELDS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
];
const MANIFEST_FIELDS = [
  ...IMPORTER_FIELDS,
  "peerDependencies",
  "peerDependenciesMeta",
];
const PEER_FIELDS = ["peerDependencies", "peerDependenciesMeta"];
/** A package name followed by `@`: the start of an alias such as `real@1.0.0`. */
const ALIAS_VALUE = /^(?:@[^/@]+\/)?[^@/(]+@/;

/**
 * @typedef {object} Manifest
 * @property {unknown} [name]
 * @property {unknown} [version]
 * @property {unknown} [license]
 */

/**
 * Where the reader finds files an install leaves behind.
 *
 * @typedef {object} ManifestSource
 * @property {(folder: string) => Record<string, any> | null} workspace The `package.json` of a workspace folder, or null.
 * @property {(name: string, version: string) => Manifest | null} installed The manifest of an installed package by name and version, or null when it is not installed.
 */

/**
 * Parses the project lockfile. pnpm may write an environment document first
 * (the tools the repository pins); the last document is the project's.
 *
 * @param {string} text The file's text.
 * @returns {Record<string, any>}
 */
export function parsePnpmLock(text) {
  const { parseAllDocuments } = require("yaml");
  const documents = parseAllDocuments(text);
  return documents.at(-1)?.toJS() ?? {};
}

/**
 * The name and version in a package identifier such as `a@1.0.0` or
 * `@s/a@1.0.0`.
 *
 * @param {string} identifier
 * @returns {{ name: string, version: string }}
 */
function splitIdentifier(identifier) {
  const at = identifier.indexOf("@", 1);
  return { name: identifier.slice(0, at), version: identifier.slice(at + 1) };
}

/**
 * The snapshot identifier a dependency value names: the value itself for an
 * alias (`real@1.0.0`), and `name@value` otherwise.
 *
 * @param {string} name The name the dependency is required by.
 * @param {string} value A version, such as `1.2.3(peer@1.0.0)`.
 * @returns {string}
 */
function snapshotIdentifier(name, value) {
  return ALIAS_VALUE.test(value) ? value : `${name}@${value}`;
}

/**
 * The package identifier of a snapshot identifier, without its peer suffix.
 *
 * @param {string} snapshot
 * @returns {string}
 */
function packageIdentifier(snapshot) {
  return snapshot.split("(")[0];
}

/**
 * Whether a package comes from somewhere other than the npm registry: a git
 * repository, a tarball or a folder, which the lockfile records with more than
 * an integrity hash.
 *
 * @param {Record<string, any>} meta
 * @returns {boolean}
 */
function isNonRegistry(meta) {
  const resolution = meta.resolution ?? {};
  return (
    resolution.integrity === undefined ||
    resolution.tarball !== undefined ||
    resolution.type !== undefined ||
    resolution.repo !== undefined ||
    resolution.directory !== undefined
  );
}

/**
 * @param {Record<string, any>} source
 * @param {string[]} fields
 * @returns {Record<string, any>}
 */
function pick(source, fields) {
  return Object.fromEntries(
    fields
      .filter((field) => source[field] !== undefined)
      .map((field) => [field, source[field]]),
  );
}

/**
 * The dependencies an importer lists, by name, as the version they resolved to.
 *
 * @param {Record<string, any>} importer
 * @returns {Record<string, string>}
 */
function importerVersions(importer) {
  /** @type {Record<string, string>} */
  const versions = {};
  for (const field of IMPORTER_FIELDS) {
    for (const [name, resolved] of Object.entries(importer[field] ?? {})) {
      versions[name] = resolved.version;
    }
  }
  return versions;
}

/**
 * The importer's dependencies as the specifiers it asked for, for a workspace
 * whose manifest is not there to read.
 *
 * @param {Record<string, any>} importer
 * @returns {Record<string, any>}
 */
function importerSpecifiers(importer) {
  /** @type {Record<string, any>} */
  const fields = {};
  for (const field of IMPORTER_FIELDS) {
    if (importer[field] !== undefined) {
      fields[field] = Object.fromEntries(
        Object.entries(importer[field]).map(([name, resolved]) => [
          name,
          resolved.specifier,
        ]),
      );
    }
  }
  return fields;
}

/**
 * The licence of an installed package, in its string form only, and only when
 * the installed manifest is the very package and version the lockfile names.
 *
 * @param {ManifestSource} source
 * @param {string} name
 * @param {string} version
 * @returns {{ license?: string }}
 */
function installedLicence(source, name, version) {
  const manifest = source.installed(name, version);
  const trusted = manifest?.name === name && manifest?.version === version;
  return trusted && typeof manifest?.license === "string"
    ? { license: manifest.license }
    : {};
}

/**
 * A snapshot's dependency map without the peers pnpm installed into it, which
 * a snapshot lists with its dependencies, optional ones included. A peer is
 * followed because the package requires it, never because it was installed.
 *
 * @param {Record<string, string> | undefined} edges
 * @param {ReadonlySet<string>} peerNames
 * @returns {Record<string, string>}
 */
function withoutPeers(edges, peerNames) {
  return Object.fromEntries(
    Object.entries(edges ?? {}).filter(([name]) => !peerNames.has(name)),
  );
}

/**
 * The entry of one snapshot: what it is, what it needs and where its licence
 * is, without the keys its dependencies resolve to.
 *
 * @param {string} snapshot The snapshot identifier, peer suffix included.
 * @param {Record<string, any>} edges The snapshot's lockfile record.
 * @param {Record<string, any>} meta The package's lockfile record.
 * @param {ManifestSource} source
 * @returns {Record<string, any>}
 */
function snapshotEntry(snapshot, edges, meta, source) {
  const { name, version } = splitIdentifier(packageIdentifier(snapshot));
  const nonRegistry = isNonRegistry(meta);
  const peerNames = new Set(Object.keys(meta.peerDependencies ?? {}));
  const required = withoutPeers(edges.dependencies, peerNames);
  const optional = withoutPeers(edges.optionalDependencies, peerNames);
  return {
    name,
    version,
    ...(nonRegistry ? { nonRegistry: true } : {}),
    ...(Object.keys(required).length > 0 ? { dependencies: required } : {}),
    ...(Object.keys(optional).length > 0
      ? { optionalDependencies: optional }
      : {}),
    ...pick(meta, PEER_FIELDS),
    ...(nonRegistry ? {} : installedLicence(source, name, version)),
  };
}

/**
 * Turns a parsed `pnpm-lock.yaml` into the `packages` table of an npm lockfile.
 *
 * Workspace folders get their name, version and dependency fields from their
 * `package.json`, because the lockfile does not carry an importer's peers.
 * Every other entry is a snapshot, keyed `node_modules/.pnpm/<snapshot>`. Each
 * entry's `resolvedDependencies` names the key of what each dependency
 * resolves to, peers pnpm installed included. A dependency of the root
 * workspace is also listed as `node_modules/<name>`, as a hoisted install would.
 *
 * @param {Record<string, any>} lock The parsed lockfile.
 * @param {ManifestSource} source Reads workspace manifests and installed packages.
 * @returns {Record<string, any>}
 */
export function packagesFromPnpmLock(lock, source) {
  /** @type {Record<string, any>} */
  const packages = {};
  const importers = lock.importers ?? {};
  const snapshots = lock.snapshots ?? {};
  /** @type {Map<string, string>} Workspace package names by folder. */
  const workspaceNames = new Map();
  const folders = Object.keys(importers).filter(
    (folder) => folder !== ROOT_IMPORTER,
  );

  for (const folder of folders) {
    const manifest = source.workspace(folder);
    const entry = manifest
      ? {
          name: manifest.name,
          version: manifest.version,
          ...pick(manifest, MANIFEST_FIELDS),
        }
      : importerSpecifiers(importers[folder]);
    packages[folder] = entry;
    workspaceNames.set(folder, entry.name ?? folder);
  }

  /**
   * The key of the entry a dependency resolves to.
   *
   * @param {string} name
   * @param {string} value The resolved version.
   * @param {string} base The folder a `link:` value is relative to.
   * @returns {string | undefined}
   */
  const resolveEdge = (name, value, base) => {
    if (value.startsWith(LINK_PREFIX)) {
      const target = path.posix.join(base, value.slice(LINK_PREFIX.length));
      return workspaceNames.has(target)
        ? `node_modules/${workspaceNames.get(target)}`
        : undefined;
    }
    const snapshot = snapshotIdentifier(name, value);
    return snapshots[snapshot] === undefined
      ? undefined
      : `${STORE}/${snapshot}`;
  };

  /**
   * @param {Record<string, string>} versions
   * @param {string} base
   * @returns {Record<string, string>}
   */
  const resolveAll = (versions, base) =>
    Object.fromEntries(
      Object.entries(versions)
        .map(([name, value]) => [name, resolveEdge(name, value, base)])
        .filter(([, key]) => key !== undefined),
    );

  for (const folder of folders) {
    packages[folder].resolvedDependencies = resolveAll(
      importerVersions(importers[folder]),
      folder,
    );
    packages[`node_modules/${workspaceNames.get(folder)}`] = {
      link: true,
      resolved: folder,
    };
  }

  for (const [snapshot, edges] of Object.entries(snapshots)) {
    const meta = lock.packages?.[packageIdentifier(snapshot)] ?? {};
    packages[`${STORE}/${snapshot}`] = {
      ...snapshotEntry(snapshot, edges, meta, source),
      resolvedDependencies: resolveAll(
        { ...edges.dependencies, ...edges.optionalDependencies },
        ROOT_IMPORTER,
      ),
    };
  }

  const root = importers[ROOT_IMPORTER] ?? {};
  for (const [name, value] of Object.entries(importerVersions(root))) {
    const key = resolveEdge(name, value, ROOT_IMPORTER);
    const alias = `node_modules/${name}`;
    if (key !== undefined && packages[alias] === undefined) {
      packages[alias] = { ...packages[key] };
    }
  }
  aliasNewestVersions(packages);
  return packages;
}

/**
 * Whether version `a` is newer than version `b`; false when either is not a
 * version this repository's release scripts read.
 *
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
function isNewer(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  return left !== null && right !== null && compareVersions(left, right) > 0;
}

/**
 * Lists every package that is not a root dependency as `node_modules/<name>`
 * too, with its newest installed version, so a step that asks for the locked
 * version of a tool (the consumer check pins `webpack`, which only a
 * dependency brings) finds one as it would in a flat tree.
 *
 * @param {Record<string, any>} packages The table, changed in place.
 */
function aliasNewestVersions(packages) {
  /** @type {Map<string, any>} */
  const newest = new Map();
  for (const [key, entry] of Object.entries(packages)) {
    if (!key.startsWith(`${STORE}/`)) {
      continue;
    }
    const held = newest.get(entry.name);
    if (held === undefined || isNewer(entry.version, held.version)) {
      newest.set(entry.name, entry);
    }
  }
  for (const [name, entry] of newest) {
    const alias = `node_modules/${name}`;
    if (packages[alias] === undefined) {
      packages[alias] = { ...entry };
    }
  }
}

/**
 * @param {string} file
 * @returns {any} The parsed JSON, or null when the file cannot be read.
 */
function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

/**
 * The names of the folders pnpm installed packages into, or none before an
 * install.
 *
 * @param {string} store
 * @returns {string[]}
 */
function storeFolders(store) {
  try {
    return readdirSync(store);
  } catch {
    return [];
  }
}

/**
 * Reads workspace manifests and installed packages from a checkout. The store
 * folders are listed once; a package is the first folder named
 * `<name>@<version>` with nothing after it or a peer suffix, so pnpm's own
 * naming is not repeated.
 *
 * @param {string} root The repository root.
 * @returns {ManifestSource}
 */
function sourceOf(root) {
  const store = path.join(root, STORE);
  const folders = storeFolders(store);
  return {
    workspace: (folder) => readJson(path.join(root, folder, "package.json")),
    installed: (name, version) => {
      const prefix = `${name.replaceAll("/", "+")}@${version}`;
      const folder = folders.find(
        (candidate) =>
          candidate === prefix ||
          candidate.startsWith(`${prefix}${PEER_SEPARATOR}`),
      );
      return folder === undefined
        ? null
        : readJson(
            path.join(store, folder, "node_modules", name, "package.json"),
          );
    },
  };
}

/**
 * Reads a checkout's `pnpm-lock.yaml` as an npm-shaped lockfile, with each
 * licence from the installed `node_modules`.
 *
 * @param {string} root The repository root.
 * @returns {{ packages: Record<string, any> }}
 */
export function readLockfile(root) {
  const lock = parsePnpmLock(readFileSync(path.join(root, LOCKFILE), "utf8"));
  return { packages: packagesFromPnpmLock(lock, sourceOf(root)) };
}

/** What separates the documents of a `pnpm-lock.yaml`. */
const DOCUMENT_SEPARATOR = "\n---\n";
/** A key of a section's children, such as `  react@19.3.1(peer@1.0.0):`. */
const SNAPSHOT_KEY = /^ {2}(?! )'?((?:@[^/@']+\/)?[^@']+)@([^(':]+)/;
/** A dependency of an importer: its name line, then its `version:` line. */
const IMPORTER_DEPENDENCY = /^ {6}'?([^':]+)'?:$/;
const IMPORTER_VERSION = /^ {8}version: (\S+)$/;
/**
 * How many lines below a dependency's name its `version:` is: pnpm writes
 * `specifier` first, then `version`.
 */
const VERSION_OFFSET = 2;
/** Moves from the newline before the last document separator to the separator. */
const PAST_NEWLINE = 1;

/**
 * The lines of a top-level section of the project's document, as pnpm writes
 * them.
 *
 * @param {string[]} lines The project's lines.
 * @param {string} key The section name, such as `importers`.
 * @returns {string[]}
 */
function sectionOf(lines, key) {
  const start = lines.indexOf(`${key}:`);
  if (start === -1) {
    return [];
  }
  const end = lines.findIndex(
    (line, index) => index > start && /^\S/.test(line),
  );
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

/**
 * The versions the root workspace depends on, without peer suffixes.
 *
 * @param {string[]} lines The project's lines.
 * @returns {Map<string, string>}
 */
function rootVersions(lines) {
  const importers = sectionOf(lines, "importers");
  const start = importers.indexOf(`  ${ROOT_IMPORTER}:`);
  if (start === -1) {
    return new Map();
  }
  const end = importers.findIndex(
    (line, index) => index > start && /^ {2}\S/.test(line),
  );
  const block = importers.slice(start + 1, end === -1 ? undefined : end);
  /** @type {Map<string, string>} */
  const versions = new Map();
  block.forEach((line, index) => {
    const name = IMPORTER_DEPENDENCY.exec(line)?.[1];
    const version = IMPORTER_VERSION.exec(
      block[index + VERSION_OFFSET] ?? "",
    )?.[1];
    if (name !== undefined && version !== undefined) {
      versions.set(name, version.split("(")[0]);
    }
  });
  return versions;
}

/**
 * The newest installed version of each package in the snapshots.
 *
 * @param {string[]} lines The project's lines.
 * @returns {Map<string, string>}
 */
function newestSnapshots(lines) {
  /** @type {Map<string, string>} */
  const newest = new Map();
  for (const line of sectionOf(lines, "snapshots")) {
    const match = SNAPSHOT_KEY.exec(line);
    if (match === null) {
      continue;
    }
    const held = newest.get(match[1]);
    if (held === undefined || isNewer(match[2], held)) {
      newest.set(match[1], match[2]);
    }
  }
  return newest;
}

/**
 * The locked version of each named package, read from the text of
 * `pnpm-lock.yaml` with no YAML parser, for a job that has nothing installed.
 * For a package from the registry it gives what `readLockfile` gives as
 * `node_modules/<name>`: the root workspace's own dependency, else the newest
 * installed version, which is how a package that only a dependency brings
 * (`webpack`) is found. A URL or an npm alias is not normalised. It relies on
 * the layout pnpm writes, where a dependency's `specifier` comes before its
 * `version`. A test holds the two readers to the same answer for the tools the
 * consumer check pins.
 *
 * @param {string} text The lockfile's text.
 * @param {string[]} names The package names.
 * @returns {Record<string, string>}
 */
export function lockedVersions(text, names) {
  const lines = text
    .slice(text.lastIndexOf(DOCUMENT_SEPARATOR) + PAST_NEWLINE)
    .split("\n");
  const root = rootVersions(lines);
  const newest = newestSnapshots(lines);
  return Object.fromEntries(
    names.map((name) => {
      const version = root.get(name) ?? newest.get(name);
      if (version === undefined) {
        throw new Error(`${name} is not in the root lockfile.`);
      }
      return [name, version];
    }),
  );
}
