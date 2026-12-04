// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { workerBundleRoot, workerEntryFile } from "./workerBundleRoot";

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const bundleRoot = workerBundleRoot(webRoot) ?? "";

/**
 * A ceiling for the whole bundle directory. The engine adds more than the
 * margin below, so this catches it returning under a chunk name that does not
 * say "maplibre". Raise it on purpose, with a reason, when the server code
 * grows.
 *
 * Measured over every file in the bundle: 668,544 bytes. The Worker renders
 * every page itself with Hono and its JSX renderer, so the bundle holds no UI
 * runtime and no router, and the ceiling sits a little above what the pages
 * and their text need (the Afrikaans catalogue is the largest part after the
 * Worker's entry). It was 3,100,000 while a React server renderer and a
 * router were in it (1,476,472 bytes once Hono served every page).
 */
const MAX_BUNDLE_BYTES = 700_000;

/**
 * The files the Cloudflare Vite plugin wrote for the Worker. The Worker only
 * renders pages, so the map engine, which loads in the browser, belongs in the
 * static assets and nowhere in this bundle (issue #419). Skipped where there
 * is no build output (a plain `npm test` on a fresh checkout).
 */
describe.skipIf(!existsSync(bundleRoot))(
  "the Worker bundle in the build output (needs `npm run build`)",
  () => {
    it("holds no map engine, engine worker or engine stylesheet", () => {
      const files = readdirSync(bundleRoot, { recursive: true }).map(String);
      expect(files).toContain(
        relative(bundleRoot, workerEntryFile(bundleRoot)),
      );
      expect(files.filter((path) => /maplibre/i.test(path))).toEqual([]);
    });

    it("is one module: nothing it imports is left out of what is uploaded", () => {
      // The deploy uploads the entry and the modules the build's manifest names
      // (data and wasm files), never another script, so a chunk the entry
      // imports fails the deploy with "No such module".
      const entry = workerEntryFile(bundleRoot);
      const scripts = readdirSync(bundleRoot, { recursive: true })
        .map(String)
        .filter((path) => /\.m?js$/.test(path))
        .map((path) => join(bundleRoot, path));
      const imported = /(?:from\s*|import\s*\(\s*)["'](\.{1,2}\/[^"']+)["']/g;
      const chunks = scripts.flatMap((file) =>
        [...readFileSync(file, "utf8").matchAll(imported)].map(
          (match) => `${relative(bundleRoot, file)} imports ${match[1]}`,
        ),
      );
      expect(scripts).toEqual([entry]);
      expect(chunks).toEqual([]);
    });

    it("stays under the size ceiling", () => {
      const bytes = readdirSync(bundleRoot, { recursive: true })
        .map((path) => statSync(join(bundleRoot, String(path))))
        .filter((entry) => entry.isFile())
        .reduce((total, entry) => total + entry.size, 0);
      expect(bytes).toBeLessThan(MAX_BUNDLE_BYTES);
    });
  },
);
