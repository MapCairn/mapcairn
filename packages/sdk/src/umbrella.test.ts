// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import * as adapter from "@mapcairn/adapter-maplibre";
import * as core from "@mapcairn/core";
import * as contracts from "@mapcairn/core/contracts";
import * as afrikaans from "@mapcairn/core/languages/af";
import * as map from "@mapcairn/map";
import * as theme from "@mapcairn/theme";
import { describe, expect, it } from "vitest";
import * as sdkAdapter from "./adapterMaplibre";
import * as sdkCore from "./core";
import * as sdkContracts from "./coreContracts";
import * as sdk from "./index";
import * as sdkAfrikaans from "./languages/af";
import type { MountLanguage } from "./map";
import * as sdkMap from "./map";
import * as sdkTheme from "./theme";

/**
 * Under the source condition the umbrella is the packages' own modules, so
 * each name it exports must be the very object the package exports. The root
 * stands for three packages; the adapter is reachable at its own subpath only.
 * The type-level collisions are checked from the API reports in
 * `packages/core/src/lint/umbrella.test.ts`, and by `tsc`.
 */

type Namespace = Readonly<Record<string, unknown>>;

const PACKAGES: Readonly<Record<string, Namespace>> = {
  core,
  map,
  theme,
};

describe("the umbrella root", () => {
  it("exports exactly the union of the three packages' names", () => {
    const union = new Set(Object.values(PACKAGES).flatMap(Object.keys));
    expect(Object.keys(sdk).sort()).toEqual([...union].sort());
  });

  it("exports each name as the package's own value", () => {
    for (const [name, namespace] of Object.entries(PACKAGES)) {
      for (const exported of Object.keys(namespace)) {
        expect(
          (sdk as Namespace)[exported],
          `${exported} from @mapcairn/${name}`,
        ).toBe(namespace[exported]);
      }
    }
  });

  it("leaves out the adapter, which only its own subpath carries, so the root holds no map engine", () => {
    for (const name of Object.keys(adapter)) {
      expect(Object.keys(sdk), name).not.toContain(name);
    }
  });

  it("hands a language pack to mountMap as it is, with no conversion", () => {
    const language: MountLanguage = sdkAfrikaans.AFRIKAANS;
    expect(language.tag).toBe("af");
  });

  it("leaves out every language pack, which a page imports by its own subpath", () => {
    for (const name of Object.keys(afrikaans)) {
      expect(Object.keys(sdk), name).not.toContain(name);
    }
  });

  it("leaves out the contract suites, which import a test runner", () => {
    for (const name of Object.keys(contracts)) {
      expect(Object.keys(sdk), name).not.toContain(name);
    }
  });
});

describe.each([
  ["@mapcairn/sdk/core", sdkCore, core],
  ["@mapcairn/sdk/core/contracts", sdkContracts, contracts],
  ["@mapcairn/sdk/map", sdkMap, map],
  ["@mapcairn/sdk/adapter-maplibre", sdkAdapter, adapter],
  ["@mapcairn/sdk/theme", sdkTheme, theme],
  ["@mapcairn/sdk/languages/af", sdkAfrikaans, afrikaans],
] as const)("%s", (_name, subpath, original) => {
  it("exports the same names as the package it stands for", () => {
    expect(Object.keys(subpath).sort()).toEqual(Object.keys(original).sort());
  });

  it("exports the package's own values", () => {
    for (const [name, value] of Object.entries(original)) {
      expect((subpath as Namespace)[name]).toBe(value);
    }
  });
});
