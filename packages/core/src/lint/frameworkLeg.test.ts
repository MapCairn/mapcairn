// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  FRAMEWORK_CLAIM,
  FRAMEWORKS,
  frameworkManifest,
  isFrameworkAppFile,
  pageProblems,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/frameworkLeg.mjs";

const REPO = path.resolve(import.meta.dirname, "../../../..");

const TARBALLS = {
  core: "mapcairn-core-0.0.0.tgz",
  theme: "mapcairn-theme-0.0.0.tgz",
  map: "mapcairn-map-0.0.0.tgz",
  "adapter-maplibre": "mapcairn-adapter-maplibre-0.0.0.tgz",
  sdk: "mapcairn-sdk-0.0.0.tgz",
};

const EXAMPLE = {
  name: "@mapcairn/example-vue",
  version: "1.0.0",
  description: "An example",
  license: "AGPL-3.0-only",
  private: true,
  type: "module",
  scripts: { dev: "vite" },
  dependencies: { "@mapcairn/sdk": "0.2.0", vue: "^3.5.46" },
  devDependencies: { vite: "^8.4.0" },
};

/** The packages of the root lockfile the throwaway app takes versions from. */
const LOCK = {
  packages: {
    "node_modules/vue": { version: "3.5.46" },
    "node_modules/vite": { version: "8.4.0" },
    "node_modules/react": { version: "19.3.1" },
    "node_modules/react-dom": { version: "19.3.1" },
    "node_modules/maplibre-gl": { version: "6.19.0" },
    // A version the example holds on its own, which wins over the root's.
    "examples/vue/node_modules/vite": { version: "8.4.2" },
  },
};

const FOLDER = "examples/vue";

/** The umbrella's manifest as it is packed: three required peers and an optional one. */
const UMBRELLA = {
  peerDependencies: {
    "maplibre-gl": "^6.18.0",
    react: "^19.0.0",
    "react-dom": "^19.0.0",
    vitest: "^5.1.0",
  },
  peerDependenciesMeta: { vitest: { optional: true } },
};

/** The same inputs with a different umbrella, for the tests of its peers. */
function manifestFor(
  umbrella: Record<string, unknown>,
  lock: { packages: Record<string, { version: string }> } = LOCK,
) {
  return frameworkManifest({
    example: EXAMPLE,
    folder: FOLDER,
    tarballs: TARBALLS,
    lock,
    umbrella,
  });
}

describe("frameworkManifest", () => {
  const manifest = manifestFor(UMBRELLA);

  it("installs the umbrella from its tarball and every other package at the version the lockfile holds", () => {
    expect(manifest.dependencies).toEqual({
      "@mapcairn/sdk": "file:../tarballs/mapcairn-sdk-0.0.0.tgz",
      vue: "3.5.46",
      react: "19.3.1",
      "react-dom": "19.3.1",
      "maplibre-gl": "6.19.0",
    });
  });

  it("takes a version the example holds on its own from its own folder first", () => {
    expect(manifest.devDependencies).toEqual({ vite: "8.4.2" });
  });

  it("pins only the required peers: an optional one is left out", () => {
    expect(Object.keys(manifest.dependencies)).not.toContain("vitest");
  });

  it("takes its peers from the umbrella's manifest: an umbrella with no React gives an app with no React", () => {
    const {
      "node_modules/react": _react,
      "node_modules/react-dom": _dom,
      ...rest
    } = LOCK.packages;
    const withoutReact = manifestFor(
      { peerDependencies: { "maplibre-gl": "^6.18.0" } },
      { packages: rest },
    );
    expect(withoutReact.dependencies).toEqual({
      "@mapcairn/sdk": "file:../tarballs/mapcairn-sdk-0.0.0.tgz",
      vue: "3.5.46",
      "maplibre-gl": "6.19.0",
    });
  });

  it("takes no peers from an umbrella that has none", () => {
    expect(Object.keys(manifestFor({}).dependencies)).toEqual([
      "@mapcairn/sdk",
      "vue",
    ]);
  });

  it("leaves a peer that is one of the SDK's own packages to the tarball overrides", () => {
    const own = manifestFor({
      peerDependencies: { "@mapcairn/core": "0.2.0" },
    });
    expect(Object.keys(own.dependencies)).toEqual(["@mapcairn/sdk", "vue"]);
  });

  it("fails when a package the example lists is not in the lockfile", () => {
    const { "node_modules/vue": _vue, ...without } = LOCK.packages;
    expect(() => manifestFor(UMBRELLA, { packages: without })).toThrow(
      /lockfile has no version of vue/,
    );
  });

  it("fails when a required peer of the umbrella is not in the lockfile", () => {
    const { "node_modules/maplibre-gl": _gl, ...without } = LOCK.packages;
    expect(() => manifestFor(UMBRELLA, { packages: without })).toThrow(
      /lockfile has no version of maplibre-gl/,
    );
  });

  it("overrides every packed package, so the umbrella's own dependencies are tarballs too", () => {
    expect(manifest.overrides).toEqual({
      "@mapcairn/core": "file:../tarballs/mapcairn-core-0.0.0.tgz",
      "@mapcairn/theme": "file:../tarballs/mapcairn-theme-0.0.0.tgz",
      "@mapcairn/map": "file:../tarballs/mapcairn-map-0.0.0.tgz",
      "@mapcairn/adapter-maplibre":
        "file:../tarballs/mapcairn-adapter-maplibre-0.0.0.tgz",
      "@mapcairn/sdk": "file:../tarballs/mapcairn-sdk-0.0.0.tgz",
    });
  });

  it("is a throwaway private app, with none of the example's scripts", () => {
    expect(manifest.private).toBe(true);
    expect(manifest.name).toBe("mapcairn-throwaway-consumer");
    expect(manifest.scripts).toBeUndefined();
  });

  it("refuses an example that lists an SDK package other than the umbrella", () => {
    const other = {
      ...EXAMPLE,
      dependencies: { ...EXAMPLE.dependencies, "@mapcairn/core": "0.2.0" },
    };
    expect(() =>
      frameworkManifest({
        example: other,
        folder: FOLDER,
        tarballs: TARBALLS,
        lock: LOCK,
        umbrella: UMBRELLA,
      }),
    ).toThrow(/lists only @mapcairn\/sdk/);
  });

  it("fails when the umbrella has no tarball", () => {
    const { sdk: _sdk, ...without } = TARBALLS;
    expect(() =>
      frameworkManifest({
        example: EXAMPLE,
        folder: FOLDER,
        tarballs: without,
        lock: LOCK,
        umbrella: UMBRELLA,
      }),
    ).toThrow(/no tarball for sdk/);
  });
});

describe("isFrameworkAppFile", () => {
  it.each([
    "index.html",
    "src/App.vue",
    "src/main.ts",
    "vite.config.ts",
    "tsconfig.json",
  ])("takes %s", (file) => {
    expect(isFrameworkAppFile(file)).toBe(true);
  });

  it.each([
    "node_modules/vue/package.json",
    "dist/index.html",
    "package.json",
    "package-lock.json",
    "README.md",
  ])("leaves out %s", (file) => {
    expect(isFrameworkAppFile(file)).toBe(false);
  });
});

const GOOD_REPORT = {
  defined: true,
  basemapsAreAnArray: true,
  basemapsAreAnAttribute: false,
  layersAreAnArray: true,
  layersAreAnAttribute: false,
  reportedZoom: "5",
  elementZoom: 5,
  layer: { id: "example-cairns", enabled: true },
  errors: [] as string[],
};

describe("pageProblems", () => {
  it("has nothing to say about a page that did all of it", () => {
    expect(pageProblems(GOOD_REPORT)).toEqual([]);
  });

  it("says when the element was not defined before the page mounted", () => {
    expect(pageProblems({ ...GOOD_REPORT, defined: false })).toEqual([
      expect.stringContaining("not a defined custom element"),
    ]);
  });

  it("says when a framework gave an object as text", () => {
    const problems = pageProblems({
      ...GOOD_REPORT,
      basemapsAreAnArray: false,
      basemapsAreAnAttribute: true,
      layersAreAnArray: false,
      layersAreAnAttribute: true,
    });
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("basemaps");
    expect(problems[1]).toContain("layers");
  });

  it("says when the framework's listener did not show the zoom the event carried", () => {
    expect(pageProblems({ ...GOOD_REPORT, reportedZoom: "" })).toEqual([
      expect.stringContaining("mapcairn-view-change"),
    ]);
  });

  it("says when setting the zoom from the framework did not move the map", () => {
    expect(pageProblems({ ...GOOD_REPORT, elementZoom: 2 })).toEqual([
      expect.stringContaining("did not move the map"),
    ]);
  });

  it("accepts a zoom the engine rounded to the one asked for", () => {
    expect(pageProblems({ ...GOOD_REPORT, elementZoom: 5.2 })).toEqual([]);
  });

  it("says when the element has no view to read a zoom from", () => {
    expect(pageProblems({ ...GOOD_REPORT, elementZoom: null })).toEqual([
      expect.stringContaining("its view is at null"),
    ]);
  });

  it.each([
    ["is missing", null],
    ["is off", { id: "example-cairns", enabled: false }],
  ])("says when the layer %s", (_name, layer) => {
    expect(pageProblems({ ...GOOD_REPORT, layer })).toEqual([
      expect.stringContaining("example-cairns"),
    ]);
  });

  it("names each error the element sent", () => {
    expect(
      pageProblems({ ...GOOD_REPORT, errors: ["style-load", "invalid-layer"] }),
    ).toEqual([
      expect.stringContaining("style-load"),
      expect.stringContaining("invalid-layer"),
    ]);
  });
});

describe("FRAMEWORKS", () => {
  it.each(FRAMEWORKS)(
    "$name has an example folder with the files the check needs",
    (framework) => {
      const folder = path.join(REPO, framework.folder);
      expect(existsSync(path.join(folder, "package.json"))).toBe(true);
      expect(existsSync(path.join(folder, "index.html"))).toBe(true);
      const manifest = JSON.parse(
        readFileSync(path.join(folder, "package.json"), "utf8"),
      );
      const sdk = Object.keys(manifest.dependencies).filter((name) =>
        name.startsWith("@mapcairn/"),
      );
      expect(sdk).toEqual(["@mapcairn/sdk"]);
    },
  );
});

describe("the SDK packages job", () => {
  const workflow = readFileSync(
    path.join(REPO, ".github/workflows/sdk-packages.yml"),
    "utf8",
  );
  const filter = /grep -Eq '([^']+)'/.exec(workflow)?.[1];

  it("runs when a file of any framework example changes", () => {
    expect(filter).toBeDefined();
    const changed = new RegExp(String(filter));
    for (const framework of FRAMEWORKS as { folder: string }[]) {
      expect(
        changed.test(`${framework.folder}/src/main.ts`),
        framework.folder,
      ).toBe(true);
    }
  });
});

describe("FRAMEWORK_CLAIM", () => {
  const consumerCheck = readFileSync(
    path.join(REPO, "scripts/release/consumerCheck.mjs"),
    "utf8",
  );

  /** The sentence the documents say once every framework is checked. */
  const CLAIM = "tested with React, Vue, Angular, Svelte and plain JavaScript";

  it.each(["README.md", "sites/docs/docs/guides/supported-versions.md"])(
    "%s does not make the five-framework claim while a framework is pending",
    (file) => {
      const pending = (FRAMEWORK_CLAIM as { pending?: boolean }[]).some(
        (entry) => entry.pending === true,
      );
      if (!pending) {
        return;
      }
      expect(readFileSync(path.join(REPO, file), "utf8")).not.toContain(CLAIM);
    },
  );

  it("names the five frameworks the project says it checks, once each", () => {
    expect(
      FRAMEWORK_CLAIM.map((entry: { name: string }) => entry.name),
    ).toEqual(["JavaScript", "React", "Vue", "Svelte", "Angular"]);
  });

  it("points each framework that is not pending at a check that exists: a consumer check function or an example the check builds", () => {
    for (const entry of FRAMEWORK_CLAIM as {
      name: string;
      leg?: string;
      example?: string;
      pending?: boolean;
    }[]) {
      if (entry.pending === true) {
        continue;
      }
      if (entry.leg !== undefined) {
        expect(consumerCheck, entry.name).toContain(`function ${entry.leg}(`);
      } else {
        expect(
          FRAMEWORKS.map((framework: { folder: string }) => framework.folder),
          entry.name,
        ).toContain(entry.example);
      }
    }
  });

  it("marks a framework as pending until its example is in FRAMEWORKS", () => {
    const built = FRAMEWORKS.map(
      (framework: { folder: string }) => framework.folder,
    );
    for (const entry of FRAMEWORK_CLAIM as {
      name: string;
      example?: string;
      pending?: boolean;
    }[]) {
      if (entry.example !== undefined) {
        expect(entry.pending === true, entry.name).toBe(
          !built.includes(entry.example),
        );
      }
    }
  });
});
