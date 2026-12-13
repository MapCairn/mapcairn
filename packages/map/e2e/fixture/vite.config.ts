// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { join } from "node:path";
import { vanillaExtractPlugin } from "@vanilla-extract/vite-plugin";
import { defaultClientConditions, defineConfig, type PluginOption } from "vite";

/** The port the fixture is served on. Set `MAPCAIRN_FIXTURE_PORT` to run beside another server; `playwright.config.ts` in `packages/web` sets it from `MAPCAIRN_E2E_PORT` when that is set. */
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
 * The export conditions that resolve the SDK packages to their source. A set
 * list replaces Vite's defaults, so they are spread back in.
 */
export const SOURCE_CONDITIONS = [
  "@mapcairn/source",
  ...defaultClientConditions,
];

/**
 * The plugins the package's source needs to run in a page. A new list on each
 * call, so the fixture and the Storybook workbench never share a plugin
 * instance.
 */
export function sourcePlugins(): PluginOption[] {
  return [vanillaExtractPlugin()];
}

/**
 * Builds and serves the component-states fixture from the package's source for
 * the browser tests in `packages/map/e2e`: one page that draws the
 * interface's primitives in every state, and one that holds the command
 * palette. It is a test tool, built into an ignored folder and
 * never part of the published package. The Storybook workbench
 * (`packages/map/.storybook`) reuses its plugins and conditions.
 */
export default defineConfig({
  root: import.meta.dirname,
  plugins: sourcePlugins(),
  resolve: { conditions: SOURCE_CONDITIONS },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rolldownOptions: {
      input: ["index.html", "palette.html", "display.html"].map((page) =>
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
