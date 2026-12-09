// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Copies the files of `@mapcairn/sdk/browser` that a page serves into
 * `MapCairnBlazor/wwwroot/mapcairn`, where ASP.NET Core serves and
 * fingerprints them: `browser.css`, `browser.js`, every `browser-*.js` beside
 * it and every language pack (`languages-*.js`). Run it before `dotnet build`
 * or `dotnet publish`, because the build lists the static files it finds.
 *
 *   node copyFiles.mjs
 */
import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const from = path.dirname(
  createRequire(import.meta.url).resolve("@mapcairn/sdk/browser"),
);
const to = path.join(
  import.meta.dirname,
  "MapCairnBlazor",
  "wwwroot",
  "mapcairn",
);
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const file of readdirSync(from)) {
  if (
    /^browser(?:-[\w-]+)?\.js$|^browser\.css$|^languages-[\w-]+\.js$/.test(file)
  ) {
    cpSync(path.join(from, file), path.join(to, file));
  }
}
