// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { changelogHeadings, headingsOf } from "./changelogHeadings";

const CHANGELOG = [
  "# Changelog",
  "",
  "Intro.",
  "",
  "## 0.2.0 (2027-01-05)",
  "",
  "### What is new",
  "",
  "- A long note that belongs to the newest release.",
  "",
  "## 0.1.0 (2026-11-21)",
  "",
  "- A note from an older release.",
].join("\n");

describe("the changelog as the Worker receives it", () => {
  it("keeps only the release headings, which are all the product page reads", () => {
    expect(headingsOf(CHANGELOG)).toBe(
      "## 0.2.0 (2027-01-05)\n## 0.1.0 (2026-11-21)\n",
    );
  });

  it("answers the changelog's raw import in the Worker's environment only", () => {
    const plugin = changelogHeadings();
    const apply = plugin.applyToEnvironment as (environment: {
      name: string;
    }) => boolean;
    expect(apply({ name: "ssr" })).toBe(true);
    expect(apply({ name: "client" })).toBe(false);
  });

  it("loads the repository's changelog as its headings and watches the file", () => {
    const watched: string[] = [];
    const file = resolve(__dirname, "../../../CHANGELOG.md");
    const source = changelogHeadings().load as unknown as (
      this: { addWatchFile(file: string): void },
      id: string,
    ) => string;
    const code = source.call(
      { addWatchFile: (path) => watched.push(path) },
      `${file}?raw`,
    );
    const text = JSON.parse(code.slice("export default ".length, -1)) as string;
    expect(text).toBe(headingsOf(readFileSync(file, "utf8")));
    expect(text).not.toContain("###");
    expect(watched).toEqual([file]);
  });

  it("leaves every other module alone", () => {
    const load = changelogHeadings().load as unknown as (id: string) => unknown;
    expect(load("/repo/README.md?raw")).toBeUndefined();
    expect(load("/repo/packages/web/src/x.ts")).toBeUndefined();
  });
});
