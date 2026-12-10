// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import path from "node:path";

/** Where GitHub serves a file of a repository as plain text, which devtools can fetch. */
const RAW_HOST = "https://raw.githubusercontent.com";

/** The repository address as a manifest writes it: `git+https://github.com/<owner>/<name>.git`. */
const GITHUB_REPOSITORY =
  /^(?:git\+)?https:\/\/github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/;

/**
 * The `sourceRoot` of a package's source maps: the package's folder in the repository at the tag of its version
 * (`https://raw.githubusercontent.com/<owner>/<name>/v<version>/<directory>/`).
 * The tarball holds no source text, so a debugger or an error tracker fetches
 * a file from here, and a bundler's source map loader, which does not read a
 * file from an address, has nothing to find on disk and warns of nothing.
 *
 * @param {Record<string, any>} manifest The package manifest, which names `version` and
 *   `repository` (`url` and `directory`).
 * @returns {string} The address, ending in a slash.
 * @throws {Error} When `repository.url` is not a GitHub address or
 *   `repository.directory` is not a non-empty string.
 */
export function sourcePrefixOf(manifest) {
  const match = GITHUB_REPOSITORY.exec(manifest.repository?.url ?? "");
  if (match === null) {
    throw new Error(
      `repository.url "${manifest.repository?.url}" is not a GitHub address, so the source maps have no place to point at.`,
    );
  }
  const directory = manifest.repository.directory;
  if (typeof directory !== "string" || directory === "") {
    throw new Error(
      `repository.directory "${directory}" is not a non-empty string, so the source maps have no folder to point at.`,
    );
  }
  return `${RAW_HOST}/${match[1]}/v${manifest.version}/${directory}/`;
}

/**
 * The path of one source file inside its package, for rolldown's
 * `sourcemapPathTransform`: the map's own `sources` entry is relative to the
 * map, so it is made relative to the package, where it does not depend on how
 * deep in `dist` the map sits.
 *
 * @param {string} packageFolder The package folder on disk.
 * @param {string} mapPath The source map's path on disk.
 * @param {string} relativeSource The `sources` entry, relative to the map.
 * @returns {string} The file's path inside the package, such as `src/index.ts`.
 */
export function sourcePathOf(packageFolder, mapPath, relativeSource) {
  const file = path.resolve(path.dirname(mapPath), relativeSource);
  return path.relative(packageFolder, file).split(path.sep).join("/");
}

/**
 * A source map's text with its `sourceRoot` set.
 *
 * @param {string} text The map's JSON.
 * @param {string} root What `sourcePrefixOf` returns.
 * @returns {string}
 */
export function withSourceRoot(text, root) {
  return JSON.stringify({ ...JSON.parse(text), sourceRoot: root });
}
