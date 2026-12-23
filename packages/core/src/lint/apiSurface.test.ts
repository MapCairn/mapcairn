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
      "createFakeServices",
      "buildThemeBootstrapScript",
      "resolveLayerTemplate",
      "coordinateSearchResult",
      // The paired query of the public encodeShapes: which shapes it leaves out.
      "unsharableShapes",
      // What a host copies from the reference host's adapters, or reads
      // beside buildThemeBootstrapScript: the layer source kit and the keys.
      "loadsFeatures",
      "detailUrl",
      "decodeDetail",
      "maxAgeFromCacheControl",
      // FetchLayerSource applies the request hook with this. The error it
      // throws stays @internal: the copy reads only its fixed message.
      "resolveRequestHook",
      "parseThemeChoice",
      "THEME_STORAGE_KEY",
      "LANGUAGE_STORAGE_KEY",
      "PROJECTION_STORAGE_KEY",
      "MAP_SHAPE_ATTRIBUTE",
      "THEME_COLOR_META",
      "THEME_COLOR_META_NAME",
      "MAX_SAVED_FEATURES",
      // Named by the public MessageParams, so it is exported, not forgotten.
      "MessageParamOverrides",
    ]) {
      expect(tagOf(core, name), name).toBe("public");
    }
  });

  it("keeps the request hook's error class @internal, because no copyable file needs the class", () => {
    expect(
      tagOf(report("packages/core/api/index.api.md"), "RequestHookError"),
    ).toBe("internal");
  });

  it("tags what only the interface and the adapter run on @internal", () => {
    const core = report("packages/core/api/index.api.md");
    for (const name of [
      // Tuning constants.
      "GLOBE_CHORD_TOLERANCE_PX",
      "NORMALISED_TILE_SIZE",
      "MAX_GREAT_CIRCLE_STEPS",
      "MIN_IDENTIFY_TOLERANCE_PX",
      "PANEL_MIN_WIDTH",
      // Helpers of the interface's flows.
      "addStop",
      "readyLayers",
      "canSaveFeatures",
      "routingErrorMessage",
      // Placement, shape evaluation and feature files.
      "MapPlacement",
      "PlacedPath",
      "DensifiedPath",
      "ShapeEvaluator",
      "ShapeLook",
      "ShapeAppearance",
      "featuresToCsv",
      "featuresToGeoJsonText",
      "FeatureFileInfo",
      // PNG helper and the defaults of the fakes.
      "pngHeader",
      "DEFAULT_FAKE_FIX",
      "FAKE_RASTER_BASEMAP",
      "SAMPLE_FEED_LAYER",
      // Names too generic for an app's namespace.
      "isolate",
      "message",
      "formatFixed",
    ]) {
      expect(tagOf(core, name), name).toBe("internal");
    }
  });

  it("gives the geometry helpers a prefix, as geometryArea and geometryLength have", () => {
    const core = report("packages/core/api/index.api.md");
    for (const name of ["geometryDifference", "geometryCentroid"]) {
      expect(tagOf(core, name), name).toBe("public");
    }
    for (const name of ["difference", "centroid"]) {
      expect(
        new RegExp(`^export (?:function|const) ${name}\\b`, "m").test(core),
        name,
      ).toBe(false);
    }
  });

  it("names the inline unions of the ports", () => {
    const core = report("packages/core/api/index.api.md");
    expect(core).toMatch(
      /export type ClipboardFailureKind = "denied" \| "unsupported" \| "failed";/,
    );
    expect(core).toMatch(
      /export type FileSaveFailureKind = "unsupported" \| "failed";/,
    );
    expect(core).toMatch(
      /export type MessageListType = "conjunction" \| "disjunction";/,
    );
    expect(core).not.toMatch(/ClipboardFailureReason|FileSaveFailureReason/);
    expect(report("packages/theme/api/index.api.md")).toMatch(
      /export type ThemeShape = "square" \| "default" \| "round";/,
    );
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
    expect(tagOf(core, "DrawnLayer")).toBe("beta");
    expect(tagOf(core, "HandlePointer")).toBe("beta");
    expect(core).not.toMatch(
      /ae-forgotten-export\) The symbol "MessageParamOverrides"/,
    );
    expect(tagOf(core, "FakeMapAdapter")).toBe("beta");
  });

  it("keeps public what a host passes the MapLibre adapter to the element with", () => {
    const core = report("packages/core/api/index.api.md");
    const adapter = report("packages/adapter-maplibre/api/index.api.md");
    expect(tagOf(core, "MapAdapter")).toBe("public");
    expect(tagOf(core, "MapAdapterFactory")).toBe("public");
    expect(core).toMatch(
      /[;{]\n {4}readonly createMapAdapter: MapAdapterFactory;/,
    );
    expect(tagOf(adapter, "createMapLibreMapAdapter")).toBe("public");
    expect(tagOf(adapter, "MapLibreMapAdapterOptions")).toBe("public");
  });

  it("tags every member of the map adapter port @beta, because what an engine must implement is still open", () => {
    const core = report("packages/core/api/index.api.md");
    const body =
      /^export interface MapAdapter \{\n([\s\S]*?)^\}/m.exec(core)?.[1] ?? "";
    const members = body.match(/^ {4}(?:readonly )?\w+[(<?:]/gm) ?? [];
    const tagged =
      body.match(/^ {4}\/\/ @beta\n {4}(?:readonly )?\w+[(<?:]/gm) ?? [];
    expect(members.length).toBeGreaterThan(0);
    expect(tagged).toHaveLength(members.length);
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

  describe("the fakes", () => {
    /** The release tag a member of a class carries in a report, or `inherit` when it has none and takes the class's. */
    function memberTag(text: string, owner: string, member: string): string {
      const block =
        new RegExp(`^export class ${owner}\\b[\\s\\S]*?^\\}`, "m").exec(
          text,
        )?.[0] ?? "";
      const declaration = new RegExp(
        `((?:^ {4}//[^\\n]*\\n)*)^ {4}(?:readonly |get |static )*${member}\\b(?=[?(:<])`,
        "m",
      ).exec(block);
      expect(declaration, `${owner}.${member}`).not.toBeNull();
      return (
        /^ {4}\/\/ @(beta|internal)\b/m.exec(declaration?.[1] ?? "")?.[1] ??
        "inherit"
      );
    }

    /** The members that only script or record a fake, and the port members and one setter that stay public, for each fake class. */
    const FAKES: Record<string, { beta: string[]; kept: string[] }> = {
      FakeClipboard: {
        beta: ["attempts", "failWith", "succeed", "written"],
        kept: ["writeText"],
      },
      FakeFileOpener: {
        beta: ["cancel", "choose", "failWith", "opens", "succeed", "waiting"],
        kept: ["open"],
      },
      FakeFileSaver: {
        beta: ["attempts", "failWith", "saved", "succeed"],
        kept: ["save"],
      },
      FakeLayerCatalogue: {
        beta: ["refreshes", "setLayers", "setState"],
        kept: ["getState", "refresh", "subscribe", "constructor"],
      },
      FakeLayerSource: {
        beta: [
          "detailRequests",
          "fail",
          "failIdentify",
          "hold",
          "holdIdentify",
          "identifyRequests",
          "requests",
          "setDetail",
          "setIdentified",
          "setOversizeAnswer",
        ],
        // examples/embed seeds its layers with setFeatures.
        kept: ["identify", "load", "loadDetail", "setFeatures"],
      },
      FakeLocationProvider: {
        beta: [
          "clearFailure",
          "emitError",
          "emitFix",
          "failWith",
          "holdNext",
          "locateCalls",
          "setFix",
          "watcherCount",
        ],
        kept: ["locate", "watch", "constructor"],
      },
      FakeMessageCatalogue: {
        beta: ["calls"],
        kept: [
          "t",
          "plural",
          "list",
          "language",
          "constructor",
          "definitionTexts",
          "layerTemplates",
          "numberingSystem",
        ],
      },
      FakeRoutingProvider: {
        beta: [
          "clearFailure",
          "failWith",
          "holdNextReachableArea",
          "holdNextRoute",
          "reachableAreaCalls",
          "routeCalls",
          "setReachableArea",
          "setRoute",
          "setSupportedModes",
        ],
        kept: ["route", "reachableArea", "constructor"],
      },
      FakeSearchProvider: {
        beta: [
          "clearFailure",
          "failWith",
          "holdNext",
          "reverseCalls",
          "searchCalls",
          "setDefaultResults",
          "setResults",
          "setReverseResult",
        ],
        kept: ["reverse", "search"],
      },
      FakeSuggestionProvider: {
        beta: [
          "clearFailure",
          "failWith",
          "holdNext",
          "setDefaultResults",
          "setResults",
          "suggestCalls",
        ],
        kept: ["suggest"],
      },
      FakeThemeSource: {
        beta: ["appliedTheme", "applyCalls", "setSystemTheme"],
        kept: ["apply", "getSystemTheme", "subscribe", "constructor"],
      },
      MemoryUrlState: {
        beta: ["writes"],
        kept: ["constructor", "link", "read", "write"],
      },
    };

    /** Every member a class declares in a report, by name. */
    function membersOf(text: string, owner: string): string[] {
      const block =
        new RegExp(`^export class ${owner}\\b[\\s\\S]*?^\\}`, "m").exec(
          text,
        )?.[0] ?? "";
      return [
        ...block.matchAll(
          /^ {4}(?:readonly |get |static |abstract )*(\w+)\??[(:<]/gm,
        ),
      ].map((match) => match[1] ?? "");
    }

    it("classifies every member of each fake, so a new scripting member fails until it is tagged or listed as public", () => {
      const core = report("packages/core/api/index.api.md");
      for (const [owner, { beta, kept }] of Object.entries(FAKES)) {
        expect(membersOf(core, owner).sort(), owner).toEqual(
          [...beta, ...kept].sort(),
        );
      }
    });

    it("tags the members that script or record a fake @beta, and keeps the port members public", () => {
      const core = report("packages/core/api/index.api.md");
      for (const [owner, { beta, kept }] of Object.entries(FAKES)) {
        expect(tagOf(core, owner), owner).toBe("public");
        for (const member of beta) {
          expect(memberTag(core, owner, member), `${owner}.${member}`).toBe(
            "beta",
          );
        }
        for (const member of kept) {
          expect(memberTag(core, owner, member), `${owner}.${member}`).toBe(
            "inherit",
          );
        }
      }
    });

    it("tags the record types of a held or recorded call @beta", () => {
      const core = report("packages/core/api/index.api.md");
      for (const name of [
        "HeldCall",
        "HeldReachableAreaCall",
        "HeldRouteCall",
        "HeldSearchCall",
        "HeldSuggestCall",
        "RecordedLayerRequest",
        "RecordedReverseCall",
        "RecordedSearchCall",
        "RecordedSuggestCall",
        "MessageCatalogueCall",
      ]) {
        expect(tagOf(core, name), name).toBe("beta");
      }
    });

    it("keeps createFakeServices, FakeServices and each fake class public", () => {
      const core = report("packages/core/api/index.api.md");
      for (const name of [
        "createFakeServices",
        "FakeServices",
        ...Object.keys(FAKES),
      ]) {
        expect(tagOf(core, name), name).toBe("public");
      }
    });
  });
});
