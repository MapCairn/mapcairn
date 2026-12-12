// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Reads one committed API report, by its path from the repository root. */
function report(file: string): string {
  return readFileSync(path.join(REPO, file), "utf8");
}

/** The release tag an export carries in a report: `public`, `beta` or `internal`. */
function tagOf(text: string, name: string): string | undefined {
  const declaration = new RegExp(
    `((?:^//[^\\n]*\\n)+)export (?:declare )?(?:abstract )?(?:function|const|class|interface|type|enum) ${name}\\b`,
    "m",
  ).exec(text);
  return /^\/\/ @(public|beta|internal)\b/m.exec(declaration?.[1] ?? "")?.[1];
}

/** Every report file of every package, as `[path, text]`. */
function allReports(): [string, string][] {
  const packages = path.join(REPO, "packages");
  return readdirSync(packages).flatMap((name) => {
    const folder = path.join(packages, name, "api");
    try {
      return readdirSync(folder)
        .filter((file) => file.endsWith(".api.md"))
        .map((file): [string, string] => {
          const relative = path.join("packages", name, "api", file);
          return [relative, report(relative)];
        });
    } catch {
      return [];
    }
  });
}

describe("the public surface the API reports freeze", () => {
  it("has no export a report cannot resolve: the browser entry exports the types its own types name", () => {
    expect(
      report("packages/sdk/api/browser.api.md").includes("ae-forgotten-export"),
    ).toBe(false);
  });

  it("has no stable export that names a @beta or @internal type", () => {
    for (const [file, text] of allReports()) {
      expect(
        text.includes("ae-incompatible-release-tags"),
        `${file} reports a release tag that is not as stable as what names it`,
      ).toBe(false);
    }
  });

  it("tags the surface and layout machinery of the interface @internal", () => {
    const core = report("packages/core/api/index.api.md");
    for (const name of [
      "surfaceReducer",
      "computeBottomSlotLayout",
      "announceBasemap",
      "describeZoomIn",
      "drawReducer",
      "pressHandle",
      "SAMPLE_TILE_LAYER",
      "chooseLayout",
      "SheetSection",
      "FocusTarget",
    ]) {
      expect(tagOf(core, name), name).toBe("internal");
    }
  });

  it("no longer exports lists that nothing read", () => {
    const core = report("packages/core/api/index.api.md");
    for (const name of ["SHEET_SECTIONS", "FOCUS_TARGETS", "SURFACE_KINDS"]) {
      expect(core.includes(`export const ${name}`), name).toBe(false);
      expect(new RegExp(`\\b${name}\\b`).test(core), name).toBe(false);
    }
  });

  it("keeps public what a host or a guide uses", () => {
    const core = report("packages/core/api/index.api.md");
    for (const name of [
      "BASEMAPS",
      "DEFAULT_BASEMAP_ID",
      "THEME_COLOR_META",
      "createFakeServices",
      "PANEL_MIN_WIDTH",
      "SAMPLE_FEED_LAYER",
      "unsharableShapes",
    ]) {
      expect(tagOf(core, name), name).toBe("public");
    }
  });

  it("tags the image plan an adapter author needs @beta, with the port", () => {
    const core = report("packages/core/api/index.api.md");
    for (const name of [
      "planRequestedImage",
      "MAX_IMAGE_SIDE_PX",
      "MAX_IMAGE_PIXELS",
    ]) {
      expect(tagOf(core, name), name).toBe("beta");
    }
  });

  it("tags the map adapter port @beta, so it can still change in 1.x", () => {
    const core = report("packages/core/api/index.api.md");
    expect(tagOf(core, "MapAdapter")).toBe("beta");
    expect(tagOf(core, "MapAdapterFactory")).toBe("beta");
  });

  it("tags the theme's font and corner options @beta, and leaves the colour options public", () => {
    const theme = report("packages/theme/api/index.api.md");
    const override = /export interface ThemeOverride \{[\s\S]*?\n\}/.exec(
      theme,
    )?.[0];
    expect(override).toBeDefined();
    expect(override).toMatch(/\/\/ @beta\n\s+fontFamily\?: string;/);
    expect(override).toMatch(/\/\/ @beta\n\s+shape\?: /);
    expect(override).not.toMatch(/\/\/ @beta\n\s+accent\?:/);
    expect(override).not.toMatch(/\/\/ @beta\n\s+colour\?:/);
  });

  it("names the element's mount helper for the bundle after the element's definition helper", () => {
    const map = report("packages/map/api/index.api.md");
    expect(tagOf(map, "mountMapCairnWith")).toBe("internal");
    expect(tagOf(map, "defineMapCairnElementWith")).toBe("internal");
    expect(map).not.toMatch(/function mountMapCairn\(/);
  });

  it("tags the adapter's tuning constant @internal", () => {
    expect(
      tagOf(
        report("packages/adapter-maplibre/api/index.api.md"),
        "TILE_LAYER_SLOW_MS",
      ),
    ).toBe("internal");
  });
});
