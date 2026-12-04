// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { workerBundleRoot } from "./workerBundleRoot";

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const bundleRoot = workerBundleRoot(webRoot) ?? "";

/**
 * A ceiling for the whole bundle directory. The engine adds more than the
 * margin below, so this catches it returning under a chunk name that does not
 * say "maplibre". Raise it on purpose, with a reason, when the server code
 * grows.
 *
 * Measured over every file in the bundle: 2,901,564 bytes before the Worker
 * rendered the privacy page itself (2,804,451 of them JavaScript), 3,006,200
 * after (+104,636). The Afrikaans chunks (`af`, `afLayerTemplates`,
 * `afDefinitionTexts`) are byte for byte what they were, so loading every
 * offered language adds nothing to them. The growth is in the Worker's entry
 * (44,820 to 174,418 bytes: the Hono app, its JSX renderer, the pages, the
 * error page and the page markup code) and in the chunks Vite now splits out
 * of the React Router server build (`tokens.css.ts.vanilla`, 72,318 bytes,
 * shared by both renderers; `releaseFacts.server`, 229,581 bytes, which sat in
 * `serverErrors` and `server-build` before), against a server build 204,263
 * bytes smaller. React Router still serves `/` and `/map` from the same
 * bundle until step 4 of plan 0020 removes it and lowers this ceiling.
 */
const MAX_BUNDLE_BYTES = 3_100_000;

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
      expect(files).toContain("index.js");
      expect(files.filter((path) => /maplibre/i.test(path))).toEqual([]);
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
