// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  assertBuilt,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/buildSdk.mjs";

/**
 * What a TypeScript project sees of `<mapcairn-map>`, from the built
 * declarations. Neither package adds `mapcairn-map` to `HTMLElementTagNameMap`:
 * a page declares it for the element type it uses (`embed-a-map.md`), so the
 * types of `@mapcairn/sdk` and `@mapcairn/sdk/browser` never conflict. Each
 * case is compiled by `tsc` in a folder under the package, so the package
 * resolves as it does for a project.
 */

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);
const SDK = path.join(REPO, "packages", "sdk");
const DIST = path.join(SDK, "dist");
const TSC = path.join(REPO, "node_modules", "typescript", "lib", "tsc.js");
const WORK = path.join(SDK, ".typings-check");
let cases = 0;

/** What a page declares for the browser route's element, as `embed-a-map.md` shows. */
const DECLARE_TAG = `import type { MapCairnMapElement } from "@mapcairn/sdk/browser";
declare global {
  interface HTMLElementTagNameMap {
    "mapcairn-map": MapCairnMapElement;
  }
}
`;

/** Each case starts `tsc` over declarations that are checked in full, which is slow on a loaded machine. */
const TSC_TIMEOUT_MS = 60_000;

beforeAll(() => {
  assertBuilt("sdk");
});

afterAll(() => {
  rmSync(WORK, { recursive: true, force: true });
});

/**
 * How a project resolves the package: through `exports` with a bundler's
 * rules, or with Node's own (`node16`). The checked file is inside the
 * package, which names itself, so `exports` decides what it imports.
 */
type Resolution = "bundler" | "node16";

/** The errors `tsc` reports for a file that imports the built entries as a project would. */
function diagnosticsOf(
  source: string,
  resolution: Resolution = "bundler",
): string[] {
  cases += 1;
  const folder = mkdtempSync(
    path.join(path.dirname(WORK), `.typings-${cases}-`),
  );
  try {
    writeFileSync(path.join(folder, "checked.ts"), source);
    writeFileSync(
      path.join(folder, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          target: "ES2022",
          module: resolution === "bundler" ? "ESNext" : "Node16",
          moduleResolution: resolution === "bundler" ? "Bundler" : "Node16",
          lib: ["ES2022", "DOM"],
          strict: true,
          noEmit: true,
          skipLibCheck: false,
          types: [],
        },
        files: ["checked.ts"],
      }),
    );
    const result = spawnSync(
      process.execPath,
      [TSC, "-p", path.join(folder, "tsconfig.json"), "--pretty", "false"],
      { encoding: "utf8", cwd: folder },
    );
    return `${result.stdout}${result.stderr}`
      .split("\n")
      .filter((line) => line.includes("error TS"));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe("the main declarations", { timeout: TSC_TIMEOUT_MS }, () => {
  it("know the tag, its properties and its events", () => {
    expect(
      diagnosticsOf(`${DECLARE_TAG}import "@mapcairn/sdk/browser";
const element = document.createElement("mapcairn-map");
element.services = {};
element.view = { center: { lat: 1, lng: 2 }, zoom: 3, bearing: 0 };
const handle = element.map;
element.addEventListener("mapcairn-click", (event) => event.detail.lat.toFixed());
element.addEventListener("mapcairn-view-change", (event) => event.detail.zoom.toFixed());
element.addEventListener("mapcairn-error", (event) => event.detail.message);
const found = document.querySelector("mapcairn-map");
void handle; void found;
`),
    ).toEqual([]);
  });

  it("give the props type either element, listing only the properties it has", () => {
    expect(
      diagnosticsOf(`import type { MapCairnMapProps } from "@mapcairn/sdk";
import type { MapCairnMapElement } from "@mapcairn/sdk/browser";
export const browser: MapCairnMapProps<MapCairnMapElement> = { zoom: 3, services: {}, regionId: "map" };
export const standard: MapCairnMapProps = { zoom: "3", "region-id": "map" };
`),
    ).toEqual([]);
    expect(
      diagnosticsOf(`import type { MapCairnMapProps } from "@mapcairn/sdk";
import type { MapCairnMapElement } from "@mapcairn/sdk/browser";
export const browser: MapCairnMapProps<MapCairnMapElement> = { messageStore: undefined };
`).join("\\n"),
    ).toContain("'messageStore'");
  });

  it("refuse what the element does not have", () => {
    const problems =
      diagnosticsOf(`${DECLARE_TAG}import "@mapcairn/sdk/browser";
const element = document.createElement("mapcairn-map");
element.zoom = 3;
element.addEventListener("mapcairn-click", (event) => event.detail.nope);
`);
    expect(problems.join("\n")).toContain("'zoom' does not exist");
    expect(problems.join("\n")).toContain("'nope' does not exist");
  });
});

describe("the element entry on its own", { timeout: TSC_TIMEOUT_MS }, () => {
  const usage = `${DECLARE_TAG}import "@mapcairn/sdk/browser/element";
const found = document.querySelector("mapcairn-map");
found?.addEventListener("mapcairn-click", (event) => event.detail.lat.toFixed());
export const zoom = found?.view?.zoom;
`;

  it.each(["bundler", "node16"] as const)(
    "resolves through exports, the %s way, and the page's declaration types the tag",
    (resolution) => {
      expect(diagnosticsOf(usage, resolution)).toEqual([]);
    },
  );
});

describe("the tag name map", { timeout: TSC_TIMEOUT_MS }, () => {
  const read = (file: string) => readFileSync(path.join(DIST, file), "utf8");

  it.each(["browser.d.ts", "browser-element.d.ts", "index.d.ts", "core.d.ts"])(
    "is not augmented by %s",
    (file) => {
      expect(read(file)).not.toMatch(
        /^\s*(declare global|interface HTMLElementTagNameMap)/m,
      );
    },
  );

  it("is not augmented by any declaration file of @mapcairn/map", () => {
    const folder = path.join(REPO, "packages", "map", "dist");
    const declarations = readdirSync(folder, { recursive: true })
      .map(String)
      .filter((file) => file.endsWith(".d.ts"));
    expect(declarations.length).toBeGreaterThan(0);
    for (const file of declarations) {
      expect(readFileSync(path.join(folder, file), "utf8")).not.toMatch(
        /^\s*(declare global|interface HTMLElementTagNameMap)/m,
      );
    }
  });

  it("takes a declaration with the root's element type while the browser route's types are imported", () => {
    expect(
      diagnosticsOf(`import "@mapcairn/sdk/browser";
import type { MapCairnMapElement } from "@mapcairn/sdk";
declare global {
  interface HTMLElementTagNameMap {
    "mapcairn-map": MapCairnMapElement;
  }
}
export const found = document.querySelector("mapcairn-map")?.services;
`),
    ).toEqual([]);
  });

  it("leaves a tag that the page has not declared as a plain element", () => {
    const problems = diagnosticsOf(`import "@mapcairn/sdk/browser";
export const view = document.querySelector("mapcairn-map")?.view;
`);
    expect(problems.join("\n")).toContain("'view' does not exist");
  });

  it("compiles the types of the umbrella and of the browser route together, with the page's declaration", () => {
    expect(
      diagnosticsOf(`import type { MapCairnMapProps } from "@mapcairn/sdk";
import type { MapCairnMapElement as MapElement } from "@mapcairn/sdk";
${DECLARE_TAG}export const props: MapCairnMapProps<MapCairnMapElement> = { zoom: 3 };
export const standard: MapElement | null = null;
export const found = document.querySelector("mapcairn-map")?.view;
`),
    ).toEqual([]);
  });
});
