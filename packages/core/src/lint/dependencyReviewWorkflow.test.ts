// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SDK_PACKAGES } from "../../../../scripts/sdkPackages.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

const KEY = "allow-dependencies-licenses:";

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

/**
 * The packages the dependency review leaves out of its licence check: every
 * line of the one folded value, blank lines included, as YAML reads it.
 */
function licenceExclusions(): string[] {
  const lines = readFileSync(
    path.join(REPO, ".github/workflows/dependency-review.yml"),
    "utf8",
  ).split("\n");
  const keys = lines.filter((line) => line.trim().startsWith(KEY));
  expect(keys.map((line) => line.trim())).toEqual([`${KEY} >-`]);
  const start = lines.indexOf(keys[0] as string);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex(
    (line) =>
      line.trim() !== "" && indentOf(line) <= indentOf(keys[0] as string),
  );
  return rest
    .slice(0, end === -1 ? rest.length : end)
    .join(" ")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
}

describe("the licence exclusions in dependency-review.yml", () => {
  it("are exactly the SDK packages, at any version", () => {
    // The dependency graph gives a version that is not on npm yet the licence of
    // the published one, so a Release pull request would be judged on an old
    // licence. The manifest and pack checks hold these packages' own licence.
    expect(licenceExclusions()).toEqual(
      SDK_PACKAGES.map((name) => `pkg:npm/@mapcairn/${name}`),
    );
  });
});
