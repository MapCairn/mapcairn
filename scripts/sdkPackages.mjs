// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

/** The export condition that points this repository's build tools at source. */
export const SOURCE_CONDITION = "@mapcairn/source";

/**
 * The public SDK packages, by folder name under `packages/`, in release and
 * build order: a package comes after every SDK package it depends on. This is
 * the one list; the scripts read it, the tests check the workflows against it,
 * and a test fails when a public workspace is missing from it or a listed one
 * does not exist. Adding a package means adding it here, once, in its place.
 */
export const SDK_PACKAGES = Object.freeze([
  "core",
  "theme",
  "map",
  "adapter-maplibre",
  "sdk",
]);

/**
 * Packages that were released and have left the release set. They are no
 * workspace and no part of the release, but the release notes and the
 * changelog still name them, so the notes check accepts their names.
 */
export const REMOVED_SDK_PACKAGES = Object.freeze(["react"]);

/**
 * The umbrella package, which re-exports every other SDK package so an app
 * installs one name (the MapLibre adapter at the subpath
 * `@mapcairn/sdk/adapter-maplibre`, the others at its root). It is the last of `SDK_PACKAGES`, and the consumer check
 * tests an app that lists only it.
 */
export const UMBRELLA_PACKAGE = "sdk";

/**
 * The SDK packages the umbrella re-exports at a subpath of its own
 * (`@mapcairn/sdk/<name>`) and not at its root, because they need a peer the
 * root must stay free of: the MapLibre adapter needs the map engine.
 */
export const SUBPATH_ONLY_PACKAGES = Object.freeze(["adapter-maplibre"]);

/**
 * Packages that are built, cruised and given API reports like the SDK packages
 * but are private and not in the release set yet. They come after every SDK
 * package, because they depend on them. A package moves from here into
 * `SDK_PACKAGES` when it joins the release. None at present: the umbrella,
 * `sdk`, joined the release after `0.1.0-rc.2`, and the MapLibre adapter joins
 * it with the release after that.
 */
export const UNRELEASED_SDK_PACKAGES = Object.freeze([]);

/**
 * The workspace folders directly under `packages/`: each directory that holds
 * a `package.json`. A `node_modules` folder, a cache folder or a stray file
 * there is no workspace and is left out.
 *
 * @param {string} root The repository root.
 * @returns {string[]} The folder names.
 */
export function workspaceFolders(root) {
  const packages = path.join(root, "packages");
  return readdirSync(packages, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "node_modules")
    .map((entry) => entry.name)
    .filter((name) => existsSync(path.join(packages, name, "package.json")));
}

/** Every package that builds to `dist`, in build order: the release set, then the unreleased ones. */
export const BUILT_SDK_PACKAGES = Object.freeze([
  ...SDK_PACKAGES,
  ...UNRELEASED_SDK_PACKAGES,
]);
