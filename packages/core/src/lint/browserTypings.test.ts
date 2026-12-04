// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  assertBuilt,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/buildSdk.mjs";

/**
 * What a TypeScript project sees of `<mapcairn-map>`, from the built
 * declarations: the tag name map is in the main declarations. API Extractor
 * drops a `declare global` block, so `scripts/declarationBlocks.mjs` adds it
 * back; these tests are what says it worked. Each case is compiled by `tsc` in
 * a folder under the package, so the package resolves as it does for a project.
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
      diagnosticsOf(`import "@mapcairn/sdk/browser";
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
    const problems = diagnosticsOf(`import "@mapcairn/sdk/browser";
const element = document.createElement("mapcairn-map");
element.zoom = 3;
element.addEventListener("mapcairn-click", (event) => event.detail.nope);
`);
    expect(problems.join("\n")).toContain("'zoom' does not exist");
    expect(problems.join("\n")).toContain("'nope' does not exist");
  });
});

describe("the element entry on its own", { timeout: TSC_TIMEOUT_MS }, () => {
  const usage = `import "@mapcairn/sdk/browser/element";
const found = document.querySelector("mapcairn-map");
found?.addEventListener("mapcairn-click", (event) => event.detail.lat.toFixed());
export const zoom = found?.view?.zoom;
`;

  it.each(["bundler", "node16"] as const)(
    "types the tag through exports, resolved the %s way, with no other import",
    (resolution) => {
      expect(diagnosticsOf(usage, resolution)).toEqual([]);
    },
  );

  it.each(["bundler", "node16"] as const)(
    "gives the main entry the same types, resolved the %s way",
    (resolution) => {
      expect(diagnosticsOf(usage.replace("/element", ""), resolution)).toEqual(
        [],
      );
    },
  );
});

describe("what the build appends to the declarations", () => {
  const read = (file: string) => readFileSync(path.join(DIST, file), "utf8");
  const fromBlock = (text: string) =>
    text.slice(text.lastIndexOf("export { }"));

  it("is the tag name map, in the main entry and in the element's", () => {
    expect(fromBlock(read("browser.d.ts"))).toMatchInlineSnapshot(`
      "export { }

      declare global {
          interface HTMLElementTagNameMap {
              /** The map element: see {@link MapCairnMapElement}. */
              "mapcairn-map": MapCairnMapElement;
          }
      }
      "
    `);
    expect(read("browser-element.d.ts")).toMatchInlineSnapshot(`
      "export { }

      import type { MapCairnMapElement } from "./browser.js";
      declare global {
          interface HTMLElementTagNameMap {
              /** The map element: see {@link MapCairnMapElement}. */
              "mapcairn-map": MapCairnMapElement;
          }
      }
      "
    `);
  });
});
