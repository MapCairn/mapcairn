// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  packagesFromBunLock,
  parseBunLock,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/lockfile.mjs";

const LOCK = `{
  "lockfileVersion": 1,
  "workspaces": {
    "": { "name": "root", "devDependencies": { "left-pad": "^1.0.0" } },
    "packages/core": {
      "name": "@mapcairn/core",
      "version": "1.2.3",
      "dependencies": { "left-pad": "^1.0.0", "@scope/dep": "^2.0.0" },
      "peerDependencies": { "lit": "^3.0.0", "react": "^19.0.0" },
      "optionalPeers": ["react"],
    },
  },
  "packages": {
    "@mapcairn/core": ["@mapcairn/core@workspace:packages/core"],
    "left-pad": ["left-pad@1.3.0", "", { "dependencies": { "kept": "^1.0.0" } }, "sha512-a"],
    "left-pad/kept": ["kept@0.9.0", "", {}, "sha512-b"],
    "@scope/dep": ["@scope/dep@2.0.1", "", { "optionalDependencies": { "x": "1" }, "peerDependencies": { "y": "^1", "z": "^1" }, "optionalPeers": ["z"] }, "sha512-c"],
    "@scope/dep/@scope/nested": ["@scope/nested@3.0.0", "", {}, "sha512-d"],
    "aliased": ["aliased@npm:real-name@4.5.6", "", {}, "sha512-e"],
    "from-git": ["from-git@github:owner/repo#abc123", { "dependencies": { "deep": "^1.0.0" } }, "abc123"],
    "@mapcairn/core/nested": ["nested@2.0.0", "", {}, "sha512-f"],
  },
}
`;

describe("parseBunLock", () => {
  it("reads the trailing commas bun writes", () => {
    expect(parseBunLock('{ "a": [1, 2,], "b": { "c": "x,}", }, }')).toEqual({
      a: [1, 2],
      b: { c: "x,}" },
    });
  });

  it("keeps an escaped quote inside a string", () => {
    expect(parseBunLock('{ "a": "say \\"hi,]\\"", }')).toEqual({
      a: 'say "hi,]"',
    });
  });
});

describe("packagesFromBunLock", () => {
  const installed: Record<string, Record<string, unknown>> = {
    "node_modules/left-pad": {
      name: "left-pad",
      version: "1.3.0",
      license: "MIT",
    },
    "node_modules/left-pad/node_modules/kept": {
      name: "kept",
      version: "0.9.0",
      license: { type: "ISC" },
    },
    "node_modules/@scope/dep": {
      name: "@scope/dep",
      version: "2.0.1",
      license: "Apache-2.0",
    },
    "node_modules/aliased": {
      name: "real-name",
      version: "9.9.9",
      license: "GPL-3.0",
    },
  };
  const packages = packagesFromBunLock(
    parseBunLock(LOCK),
    (key: string) => installed[key] ?? null,
  );

  it("describes a workspace as npm does: a folder entry and a link to it", () => {
    expect(packages["node_modules/@mapcairn/core"]).toEqual({
      link: true,
      resolved: "packages/core",
    });
    expect(packages["packages/core"]).toMatchObject({
      name: "@mapcairn/core",
      version: "1.2.3",
      dependencies: { "left-pad": "^1.0.0", "@scope/dep": "^2.0.0" },
      peerDependencies: { lit: "^3.0.0", react: "^19.0.0" },
      peerDependenciesMeta: { react: { optional: true } },
    });
  });

  it("places a nested key under its parent's node_modules, scopes included", () => {
    expect(packages["node_modules/left-pad/node_modules/kept"].version).toBe(
      "0.9.0",
    );
    expect(
      packages["node_modules/@scope/dep/node_modules/@scope/nested"].version,
    ).toBe("3.0.0");
  });

  it("carries versions, dependencies and optional peers of a package", () => {
    expect(packages["node_modules/@scope/dep"]).toMatchObject({
      version: "2.0.1",
      optionalDependencies: { x: "1" },
      peerDependencies: { y: "^1", z: "^1" },
      peerDependenciesMeta: { z: { optional: true } },
    });
  });

  it("takes the licence from the installed manifest, in its string form only", () => {
    expect(packages["node_modules/left-pad"].license).toBe("MIT");
    expect(packages["node_modules/@scope/dep"].license).toBe("Apache-2.0");
    expect(
      packages["node_modules/left-pad/node_modules/kept"].license,
    ).toBeUndefined();
  });

  it("names an alias by the package it installs", () => {
    expect(packages["node_modules/aliased"]).toMatchObject({
      name: "real-name",
      version: "4.5.6",
    });
  });

  it("leaves the licence out when the installed manifest is another version of the package", () => {
    expect(packages["node_modules/aliased"].license).toBeUndefined();
  });

  it("flags a package from a git source and still reads its dependencies", () => {
    expect(packages["node_modules/from-git"]).toMatchObject({
      nonRegistry: true,
      dependencies: { deep: "^1.0.0" },
    });
    expect(packages["node_modules/left-pad"].nonRegistry).toBeUndefined();
  });

  it("puts a key under a workspace package in that workspace's node_modules", () => {
    expect(packages["packages/core/node_modules/nested"].version).toBe("2.0.0");
  });

  it("leaves the licence out when the package is not installed", () => {
    const bare = packagesFromBunLock(parseBunLock(LOCK), () => null);
    expect(bare["node_modules/left-pad"].license).toBeUndefined();
  });
});
