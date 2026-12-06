// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Copies the files of `@mapcairn/sdk/browser` that a page serves into
 * `./mapcairn`: `browser.css`, `browser.js`, every `browser-*.js` beside it
 * and every language pack (`languages-*.js`), which a page loads only when it
 * wants that language. The page loads them from there, so any static server
 * can serve it, and a pack comes from the same version as `browser.js`.
 *
 *   node copyFiles.mjs
 */
import { cpSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const from = path.dirname(
  createRequire(import.meta.url).resolve("@mapcairn/sdk/browser"),
);
const to = path.join(import.meta.dirname, "mapcairn");
mkdirSync(to, { recursive: true });
for (const file of readdirSync(from)) {
  if (
    /^browser(?:-[\w-]+)?\.js$|^browser\.css$|^languages-[\w-]+\.js$/.test(file)
  ) {
    cpSync(path.join(from, file), path.join(to, file));
  }
}
