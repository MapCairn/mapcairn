// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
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
 * Measured over every file in the bundle: 604,416 bytes, in one script and one
 * stylesheet (the Worker is built as a single module). The stylesheet grew when
 * the token custom properties took readable names (`--mapcairn-colour-surface`
 * for `--rogqo00`), which every rule repeats. The release facts on
 * the product page read the section headings of `CHANGELOG.md` only
 * (`vite/changelogHeadings.ts`), so a release adds one line, not its notes
 * (the whole file was 94,500 bytes at 0.6.0). The Worker renders every
 * page itself with Hono and its JSX renderer, so the bundle holds no UI runtime
 * and no router, and the ceiling sits a little above what the pages and their
 * text need. It was 3,100,000 while a React server renderer and a router were
 * in it (1,476,472 bytes once Hono served every page).
 */
const MAX_BUNDLE_BYTES = 616_000;

/**
 * The files the Cloudflare Vite plugin wrote for the Worker. The Worker only
 * renders pages, so the map engine, which loads in the browser, belongs in the
 * static assets and nowhere in this bundle (issue #419). Skipped where there
 * is no build output (a plain `npm test` on a fresh checkout), unless
 * `MAPCAIRN_REQUIRE_BUILD_OUTPUT=1` is set, as the CI step after the build
 * does: there a missing output fails the tests.
 */
describe.skipIf(
  !existsSync(bundleRoot) && process.env.MAPCAIRN_REQUIRE_BUILD_OUTPUT !== "1",
)("the Worker bundle in the build output (needs `pnpm run build`)", () => {
  it("holds no map engine, engine worker or engine stylesheet", () => {
    const files = readdirSync(bundleRoot, { recursive: true }).map(String);
    expect(files).toContain(relative(bundleRoot, workerEntryFile(bundleRoot)));
    expect(files.filter((path) => /maplibre/i.test(path))).toEqual([]);
  });

  it("is one module: no script it imports is left out of what is uploaded", () => {
    // The deploy uploads the entry and the modules the build lists under
    // `manifest.modules` in `worker.config.json` (data and wasm files), never
    // another script, so a chunk the entry imports fails the deploy with "No
    // such module". Imports of a script (`from`, `import()` and a bare
    // `import "./x.js"`, with or without spaces) are all refused, and so is
    // `new URL("./x", import.meta.url)` for a file the build does not list.
    const entry = workerEntryFile(bundleRoot);
    const listed = new Set(
      Object.keys(
        (
          JSON.parse(
            readFileSync(join(bundleRoot, "..", "worker.config.json"), "utf8"),
          ) as { manifest: { modules: Record<string, unknown> } }
        ).manifest.modules,
      ),
    );
    const scripts = readdirSync(bundleRoot, { recursive: true })
      .map(String)
      .filter((path) => /\.m?js$/.test(path))
      .map((path) => join(bundleRoot, path));
    const importedScript =
      /(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.{1,2}\/[^"']+\.m?js)["']/g;
    const urlFile =
      /new\s+URL\(\s*["'](\.{1,2}\/[^"']+)["']\s*,\s*import\.meta\.url/g;
    const unuploaded = scripts.flatMap((file) => {
      const text = readFileSync(file, "utf8");
      const specifiers = [
        ...[...text.matchAll(importedScript)].map((match) => match[1]),
        ...[...text.matchAll(urlFile)]
          .map((match) => match[1])
          .filter(
            (specifier) =>
              !listed.has(
                relative(bundleRoot, resolve(dirname(file), specifier ?? "")),
              ),
          ),
      ];
      return specifiers.map(
        (specifier) => `${relative(bundleRoot, file)} imports ${specifier}`,
      );
    });
    expect(scripts).toEqual([entry]);
    expect(unuploaded).toEqual([]);
  });

  it("holds the changelog's headings for the release facts and none of its notes", () => {
    const changelog = readFileSync(
      join(webRoot, "..", "..", "CHANGELOG.md"),
      "utf8",
    );
    const sections = changelog.split(/^## /m).slice(1);
    const note = (section: string) =>
      section
        .split("\n")
        .find((line) => line.startsWith("- ") && line.length > 40);
    const bundle = readFileSync(workerEntryFile(bundleRoot), "utf8");
    const [newest, ...older] = sections;
    expect(bundle).toContain(`## ${(newest ?? "").split("\n")[0]}`);
    const notes = [newest, ...older].flatMap((section) => {
      const line = note(section ?? "");
      return line === undefined ? [] : [line.slice(0, 40)];
    });
    expect(notes.length).toBeGreaterThan(1);
    for (const line of notes) {
      expect(bundle).not.toContain(line);
    }
  });

  it("stays under the size ceiling", () => {
    const bytes = readdirSync(bundleRoot, { recursive: true })
      .map((path) => statSync(join(bundleRoot, String(path))))
      .filter((entry) => entry.isFile())
      .reduce((total, entry) => total + entry.size, 0);
    expect(bytes).toBeLessThan(MAX_BUNDLE_BYTES);
  });
});
