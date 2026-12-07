// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Packs one SDK package with a manifest fit to publish.
 *
 * The packages name the `@mapcairn/source` condition in `exports`, which this
 * repository's build and tests resolve to the `src` files. A tarball holds
 * `dist` only, so the published manifest must not name a condition whose files
 * are not in it. `npm pack` cannot rewrite `exports` (and runs no script under
 * `--ignore-scripts`, which every pack here uses), so the package is copied to
 * a scratch folder with the rewritten manifest and packed from there.
 */
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parsePackListing, runNpm } from "./npm.mjs";

/** The export condition that points this repository's tools at source. */
export const SOURCE_CONDITION = "@mapcairn/source";

/**
 * A copy of a value with the source condition removed from every object in it.
 *
 * @param {unknown} value
 * @returns {unknown}
 */
function withoutSourceCondition(value) {
  if (typeof value !== "object" || value === null) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([condition]) => condition !== SOURCE_CONDITION)
      .map(([condition, nested]) => [
        condition,
        withoutSourceCondition(nested),
      ]),
  );
}

/**
 * The manifest a tarball carries: the package's own, without the source
 * condition in `exports`.
 *
 * @param {Record<string, any>} manifest The package manifest.
 * @returns {Record<string, any>} A new object; the argument is not changed.
 */
export function publishedManifest(manifest) {
  if (manifest.exports === undefined) {
    return { ...manifest };
  }
  return { ...manifest, exports: withoutSourceCondition(manifest.exports) };
}

/**
 * Runs npm pack in a folder and fails with npm's message.
 *
 * @param {string[]} args The arguments after `pack`.
 * @param {string} folder
 * @returns {string} The standard output.
 */
function pack(args, folder) {
  const result = runNpm(["pack", "--ignore-scripts", "--json", ...args], {
    cwd: folder,
  });
  if (result.status !== 0) {
    throw new Error(`npm pack failed in ${folder}:\n${result.stderr}`);
  }
  return result.stdout;
}

/**
 * Packs a package into `destination`. The files are the ones npm would pack
 * from the folder (its `files` list), and the manifest is `publishedManifest`.
 * The folder itself is not changed.
 *
 * @param {string} folder The package folder.
 * @param {string} destination An existing folder to write the tarball to.
 * @returns {string} The tarball's file name.
 */
export function packPackage(folder, destination) {
  const { files } = parsePackListing(pack(["--dry-run"], folder));
  const scratch = mkdtempSync(path.join(tmpdir(), "mapcairn-pack-"));
  try {
    for (const { path: file } of files) {
      const target = path.join(scratch, file);
      mkdirSync(path.dirname(target), { recursive: true });
      copyFileSync(path.join(folder, file), target);
    }
    const manifest = JSON.parse(
      readFileSync(path.join(folder, "package.json"), "utf8"),
    );
    writeFileSync(
      path.join(scratch, "package.json"),
      `${JSON.stringify(publishedManifest(manifest), null, 2)}\n`,
    );
    return parsePackListing(pack(["--pack-destination", destination], scratch))
      .filename;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
