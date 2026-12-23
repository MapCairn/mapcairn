// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { STATUS_LINE } from "./productContent";

/** The umbrella package's version, which the release script keeps current. */
const SDK_VERSION: string = JSON.parse(
  readFileSync(path.resolve(__dirname, "../../../sdk/package.json"), "utf8"),
).version;

/** What the status line must say for a version: not yet 1.0, a candidate for a release, or stable. */
function wordingFor(version: string): string {
  if (version.includes("-rc.")) {
    return "release candidate";
  }
  return version.startsWith("0.") ? "before version 1.0" : "It is stable";
}

describe("the product page's status line", () => {
  it("says what the SDK's version is", () => {
    expect(
      STATUS_LINE,
      `@mapcairn/sdk is ${SDK_VERSION}, so rewrite STATUS_LINE in packages/web/src/product/productContent.ts to say so.`,
    ).toContain(wordingFor(SDK_VERSION));
  });
});
