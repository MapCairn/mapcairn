// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  checkInstalled,
  lowestVersion,
  peerFloor,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/maplibreFloor.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

describe("lowestVersion", () => {
  it.each([
    ["^6.21.0", "6.21.0"],
    ["6.21.0", "6.21.0"],
    ["~6.21.1", "6.21.1"],
  ])("reads %s as %s", (range, version) => {
    expect(lowestVersion(range)).toBe(version);
  });

  it.each(["^6", "latest", ">=6.21.0", "^6.21.0 || ^7.0.0", "^6.21.0-rc.1"])(
    "refuses %s, which has no single lowest release",
    (range) => {
      expect(() => lowestVersion(range)).toThrow(/lowest version/);
    },
  );
});

describe("the MapLibre floor workflow", () => {
  const workflow = readFileSync(
    path.join(REPO, ".github/workflows/maplibre-floor.yml"),
    "utf8",
  );

  it("installs the floor the script names, proves it, then runs the adapter's tests, in that order", () => {
    const install = workflow.indexOf(
      '"maplibre-gl@$(node scripts/maplibreFloor.mjs)"',
    );
    const check = workflow.indexOf("node scripts/maplibreFloor.mjs --check");
    const tests = workflow.indexOf(
      "pnpm --filter @mapcairn/adapter-maplibre run test",
    );
    expect(install).toBeGreaterThan(-1);
    expect(check).toBeGreaterThan(install);
    expect(tests).toBeGreaterThan(check);
  });

  it("cannot save a cache, because it installs off the lockfile", () => {
    expect(workflow).toMatch(/^ {4}cache-mode: read$/m);
  });
});

describe("the repository's own range", () => {
  it("has a floor that is the adapter's peer range", () => {
    expect(peerFloor(REPO)).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe("checkInstalled", () => {
  const folders: string[] = [];
  afterEach(() => {
    for (const folder of folders.splice(0)) {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  /** A copy of the adapter's layout with the given installed engine version. */
  function repoWith(installed: string): string {
    const root = mkdtempSync(path.join(tmpdir(), "maplibre-floor-"));
    folders.push(root);
    const adapter = path.join(root, "packages/adapter-maplibre");
    mkdirSync(path.join(adapter, "node_modules/maplibre-gl"), {
      recursive: true,
    });
    writeFileSync(
      path.join(adapter, "package.json"),
      JSON.stringify({ peerDependencies: { "maplibre-gl": "^6.21.0" } }),
    );
    writeFileSync(
      path.join(adapter, "node_modules/maplibre-gl/package.json"),
      JSON.stringify({ version: installed }),
    );
    return root;
  }

  it("passes when the adapter resolves the floor", () => {
    expect(checkInstalled(repoWith("6.21.0"))).toBe("6.21.0");
  });

  it("fails when the adapter resolves a newer release", () => {
    expect(() => checkInstalled(repoWith("6.22.0"))).toThrow(
      /6\.22\.0.*6\.21\.0/,
    );
  });
});
