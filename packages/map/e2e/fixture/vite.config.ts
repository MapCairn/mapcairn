// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { join } from "node:path";
import { vanillaExtractPlugin } from "@vanilla-extract/vite-plugin";
import { defaultClientConditions, defineConfig } from "vite";

/** The port the fixture is served on. Set `MAPCAIRN_FIXTURE_PORT` to run beside another server. */
export const FIXTURE_PORT = Number(process.env.MAPCAIRN_FIXTURE_PORT || 4894);

/**
 * The policy the production host sends, as far as a page of the fixture needs
 * it: scripts and styles from the page's own origin only, so a `style`
 * attribute in markup, an inline `<style>` or a load from elsewhere is a
 * violation. A style a script sets through the CSSOM is not blocked by the
 * policy, so the spec reads the live document for `style` attributes too.
 */
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'";

/**
 * Builds and serves the component-states fixture from the package's source for
 * the browser tests in `packages/map/e2e`: one page that draws the
 * interface's primitives in every state, and one that holds the tour card in a
 * whole map's layout. It is a test tool, built into an ignored folder and
 * never part of the published package.
 */
export default defineConfig({
  root: import.meta.dirname,
  plugins: [vanillaExtractPlugin()],
  resolve: { conditions: ["@mapcairn/source", ...defaultClientConditions] },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rolldownOptions: {
      input: ["index.html", "tour-card.html", "palette.html"].map((page) =>
        join(import.meta.dirname, page),
      ),
    },
  },
  preview: {
    port: FIXTURE_PORT,
    strictPort: true,
    host: "127.0.0.1",
    headers: { "Content-Security-Policy": POLICY },
  },
});
