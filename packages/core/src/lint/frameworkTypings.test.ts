// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  assertBuilt,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/buildSdk.mjs";

/**
 * What a framework's templates make of `<mapcairn-map>` once a project adds
 * the declaration the guide shows. Each declaration is a file under
 * `examples/typings/<framework>`; the guide quotes that file, so what these
 * tests compile is what a reader copies. Each folder has a `valid` file that
 * must compile and an `invalid` file, with a misspelt property and, where the
 * framework types events, a misspelt event field, that must not. The
 * framework's own type packages are development dependencies of that example
 * only.
 */

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);
const TYPINGS = path.join(REPO, "examples", "typings");
const TSC = path.join(REPO, "node_modules", "typescript", "lib", "tsc.js");

/** Each case starts `tsc` over a framework's declarations, which is slow on a loaded machine. */
const TSC_TIMEOUT_MS = 60_000;

interface Framework {
  readonly folder: string;
  /** The extension of the `valid` and `invalid` files. */
  readonly extension: "ts" | "tsx";
  /** What `invalid` must be told off for, besides `zomm`. */
  readonly alsoRefuses: readonly string[];
}

const FRAMEWORKS: readonly Framework[] = [
  { folder: "react", extension: "tsx", alsoRefuses: ["nope"] },
  { folder: "preact", extension: "tsx", alsoRefuses: ["nope"] },
  { folder: "solid", extension: "tsx", alsoRefuses: ["nope"] },
  { folder: "vue", extension: "ts", alsoRefuses: [] },
  { folder: "svelte", extension: "ts", alsoRefuses: ["nope"] },
  { folder: "astro", extension: "ts", alsoRefuses: [] },
  { folder: "qwik", extension: "tsx", alsoRefuses: ["nope"] },
];

beforeAll(() => {
  assertBuilt("sdk");
});

/** What `tsc` prints for a project, one line each: nothing when it compiles, and an error's detail lines with it. */
function diagnosticsOf(project: string): string[] {
  const result = spawnSync(
    process.execPath,
    [TSC, "-p", project, "--pretty", "false"],
    { encoding: "utf8", cwd: path.dirname(project) },
  );
  return `${result.stdout}${result.stderr}`
    .split("\n")
    .filter((line) => line.trim() !== "");
}

/** The errors for a folder's `invalid` file, in place of its `valid` one. */
function invalidDiagnostics({ folder, extension }: Framework): string[] {
  const dir = path.join(TYPINGS, folder);
  const { include } = JSON.parse(
    readFileSync(path.join(dir, "tsconfig.json"), "utf8"),
  ) as { include: string[] };
  const project = path.join(dir, "tsconfig.invalid.json");
  writeFileSync(
    project,
    JSON.stringify({
      extends: "./tsconfig.json",
      include: include.map((entry) =>
        entry === `valid.${extension}` ? `invalid.${extension}` : entry,
      ),
    }),
  );
  try {
    return diagnosticsOf(project);
  } finally {
    rmSync(project, { force: true });
  }
}

describe.each(FRAMEWORKS)("the $folder declaration", (framework) => {
  it("accepts a valid use", { timeout: TSC_TIMEOUT_MS }, () => {
    expect(
      diagnosticsOf(path.join(TYPINGS, framework.folder, "tsconfig.json")),
    ).toEqual([]);
  });

  it("refuses a misspelt property and a misspelt event field", {
    timeout: TSC_TIMEOUT_MS,
  }, () => {
    const problems = invalidDiagnostics(framework).join("\n");
    expect(problems).toContain("'zomm'");
    for (const field of framework.alsoRefuses) {
      expect(problems).toContain(`'${field}'`);
    }
  });
});
