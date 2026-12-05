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

const OPTION = /\n( +)allow-dependencies-licenses: >-\n((?:\1 +\S.*\n)+)/;

/** The packages the dependency review leaves out of its licence check. */
function licenceExclusions(): string[] {
  const workflow = readFileSync(
    path.join(REPO, ".github/workflows/dependency-review.yml"),
    "utf8",
  );
  const block = OPTION.exec(workflow)?.[2] ?? "";
  return block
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
