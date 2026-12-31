// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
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

/** The Node line that contributors, CI and the hosted builds use. */
const CURRENT_NODE = readFileSync(
  path.join(REPO, ".node-version"),
  "utf8",
).trim();

/** The oldest Node line the root manifest's `engines` allows. */
const OLDEST_NODE = manifest("package.json").engines?.node.replace(">=", "");

interface Workflow {
  readonly jobs: Record<
    string,
    {
      readonly steps: readonly {
        readonly uses?: string;
        readonly with?: Record<string, unknown>;
      }[];
    }
  >;
}

/** The inputs that choose the Node line in one job's `setup-node` step. */
function nodeSetup(file: string, job: string): Record<string, unknown> {
  const workflow = parse(
    readFileSync(path.join(REPO, ".github/workflows", file), "utf8"),
  ) as Workflow;
  const step = workflow.jobs[job]?.steps.find((candidate) =>
    candidate.uses?.startsWith("actions/setup-node@"),
  );
  return Object.fromEntries(
    Object.entries(step?.with ?? {}).filter(([key]) =>
      key.startsWith("node-version"),
    ),
  );
}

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

  it("names the Node line in .node-version and the oldest line engines allows, and nothing else, as promised", () => {
    const promised = GUIDE.split("\n").find((line) =>
      line.startsWith("- Promised: Node "),
    );
    const lines = [...(promised ?? "").matchAll(/Node (\d+)/g)].map(
      (match) => match[1],
    );
    expect(new Set(lines)).toEqual(new Set([CURRENT_NODE, OLDEST_NODE]));
  });
});

describe("the Node lines CI runs", () => {
  it("runs the required build and e2e checks on the line in .node-version", () => {
    const current = { "node-version-file": ".node-version" };
    expect(nodeSetup("ci.yml", "build")).toEqual(current);
    expect(nodeSetup("playwright.yml", "shard")).toEqual(current);
  });

  it("runs the required SDK packages check on the oldest supported line, which also has the corepack its Yarn leg needs", () => {
    expect(nodeSetup("sdk-packages.yml", "sdk-packages")).toEqual({
      "node-version": Number(OLDEST_NODE),
    });
  });

  it("checks the release's own tarballs on the oldest supported line, for the same reason", () => {
    expect(nodeSetup("release.yml", "check")).toEqual({
      "node-version": Number(OLDEST_NODE),
    });
  });

  it("runs the unit tests on the oldest supported line as well", () => {
    expect(nodeSetup("ci.yml", "node-24")).toEqual({
      "node-version": Number(OLDEST_NODE),
    });
  });
});
