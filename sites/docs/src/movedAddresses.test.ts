// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const redirects = readFileSync(
  new URL("../static/_redirects", import.meta.url),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split(" "));

describe("the addresses that have moved", () => {
  it("sends the license guide's old address, which published package READMEs link to, to the new one", () => {
    const target = ["/guides/license/", "301"];
    expect(redirects).toContainEqual(["/guides/licence", ...target]);
    expect(redirects).toContainEqual(["/guides/licence/", ...target]);
  });

  it("sends every moved guide to a guide that exists", () => {
    for (const [, target = ""] of redirects) {
      const source = new URL(
        `../docs/${target.replace(/^\/|\/$/g, "")}.md`,
        import.meta.url,
      );
      expect(existsSync(fileURLToPath(source)), target).toBe(true);
    }
  });
});
