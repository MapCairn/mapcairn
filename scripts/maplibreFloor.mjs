// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ADAPTER_FOLDER = "packages/adapter-maplibre";
const ENGINE = "maplibre-gl";

/** A caret, tilde or bare range over one plain release: its lowest release is the number itself. */
const SINGLE_RELEASE = /^[~^]?(\d+\.\d+\.\d+)$/;

/**
 * The lowest release a range allows. Only a caret, tilde or bare range over a
 * plain release has one that can be read without a registry, so anything else
 * throws and a person decides how the check should read it.
 * @param {string} range A semver range such as `^6.21.0`.
 * @returns {string} The release, such as `6.21.0`.
 */
export function lowestVersion(range) {
  const match = SINGLE_RELEASE.exec(range.trim());
  if (match === null) {
    throw new Error(`Cannot read the lowest version of "${range}".`);
  }
  return match[1];
}

/**
 * @param {string} file A JSON file.
 * @returns {any} Its parsed content.
 */
function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

/**
 * The lowest `maplibre-gl` release the adapter's peer range allows.
 * @param {string} repo The repository root.
 * @returns {string} The release, such as `6.21.0`.
 */
export function peerFloor(repo) {
  const manifest = readJson(path.join(repo, ADAPTER_FOLDER, "package.json"));
  return lowestVersion(manifest.peerDependencies[ENGINE]);
}

/**
 * Proves the adapter resolves the floor, so the check cannot pass by testing
 * whatever the lockfile holds.
 * @param {string} repo The repository root.
 * @returns {string} The installed release, when it is the floor.
 */
export function checkInstalled(repo) {
  const floor = peerFloor(repo);
  const installed = readJson(
    path.join(repo, ADAPTER_FOLDER, "node_modules", ENGINE, "package.json"),
  ).version;
  if (installed !== floor) {
    throw new Error(
      `The adapter resolves ${ENGINE} ${installed}, not the floor ${floor}.`,
    );
  }
  return installed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const repo = path.resolve(path.dirname(process.argv[1]), "..");
  if (process.argv[2] === "--check") {
    console.log(
      `${ENGINE} ${checkInstalled(repo)} is installed for the adapter.`,
    );
  } else {
    console.log(peerFloor(repo));
  }
}
