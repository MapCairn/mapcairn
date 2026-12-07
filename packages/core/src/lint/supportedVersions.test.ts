// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  SDK_PACKAGES,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/sdkPackages.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

interface Manifest {
  readonly engines?: Record<string, string>;
  readonly peerDependencies?: Record<string, string>;
}

function manifest(file: string): Manifest {
  return JSON.parse(readFileSync(path.join(REPO, file), "utf8")) as Manifest;
}

const GUIDE = readFileSync(
  path.join(REPO, "sites/docs/docs/guides/supported-versions.md"),
  "utf8",
);

/** Every range one peer name carries across the five SDK packages. */
function peerRanges(name: string): string[] {
  return (SDK_PACKAGES as string[])
    .map(
      (pkg) =>
        manifest(`packages/${pkg}/package.json`).peerDependencies?.[name],
    )
    .filter((range): range is string => range !== undefined);
}

describe("the supported versions guide", () => {
  it("asks for no React, because no SDK package has it as a peer", () => {
    expect([...peerRanges("react"), ...peerRanges("react-dom")]).toEqual([]);
    expect(GUIDE).not.toMatch(/\| React /);
  });

  it("states the MapLibre range the adapter and the umbrella require", () => {
    const ranges = peerRanges("maplibre-gl");
    expect(new Set(ranges).size).toBe(1);
    expect(GUIDE).toContain(`\`maplibre-gl\` \`${ranges[0]}\``);
  });

  it("states the Node and pnpm the repository requires", () => {
    const { engines } = manifest("package.json");
    expect(GUIDE).toContain(`Node \`${engines?.node}\``);
    expect(GUIDE).toContain(`pnpm \`${engines?.pnpm}\``);
  });
});
