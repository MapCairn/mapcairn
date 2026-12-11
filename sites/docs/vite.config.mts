// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

/**
 * Builds the documentation site's Worker for `cf build` and `cf dev`. Vite
 * does not build the site: Docusaurus writes it to `build/` first, and Vite
 * copies that folder as it is (`publicDir`) into the Worker's static assets,
 * beside the bundled Worker (`workers/app.ts`, named in
 * `cloudflare.config.ts`). The file is `.mts` because the package is not an
 * ES module package and the plugin is ES module only.
 */
export default defineConfig({
  publicDir: "build",
  plugins: [cloudflare({ types: { generate: false } })],
});
