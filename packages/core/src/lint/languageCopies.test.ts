// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The umbrella stands for each language file of `core` under its own name, and
 * hands a pack to `mountMap` as it is. This runs over every file in
 * `src/languages`, so a new language is covered with no edit, and reads the
 * source of the two packages as they are under the source condition.
 */

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);
const TAGS = readdirSync(path.join(REPO, "packages/core/src/languages"))
  .filter((file) => file.endsWith(".ts"))
  .map((file) => file.replace(/\.ts$/, ""));

type Namespace = Readonly<Record<string, unknown>>;

/** The modules of one language in `core` and in the umbrella. */
async function modulesOf(
  tag: string,
): Promise<{ readonly core: Namespace; readonly sdk: Namespace }> {
  return {
    core: await import(`../languages/${tag}.ts`),
    sdk: await import(`../../../sdk/src/languages/${tag}.ts`),
  };
}

describe("the language files", () => {
  it("are found, so the tests below are not empty", () => {
    expect(TAGS.length).toBeGreaterThan(0);
  });

  it.each(TAGS)(
    "of %s are the same in the umbrella as in core",
    async (tag) => {
      const { core, sdk } = await modulesOf(tag);
      expect(Object.keys(sdk).sort()).toEqual(Object.keys(core).sort());
      for (const [name, value] of Object.entries(core)) {
        expect(sdk[name], name).toBe(value);
      }
    },
  );

  it.each(TAGS)(
    "of %s export one pack, whose tag is the file's",
    async (tag) => {
      const { core } = await modulesOf(tag);
      const packs = Object.values(core) as { tag: string }[];
      expect(packs).toHaveLength(1);
      expect(packs[0]?.tag).toBe(tag);
    },
  );

  it.each(TAGS)(
    "of %s are left out of the umbrella's root, by its API report",
    async (tag) => {
      const { core } = await modulesOf(tag);
      const report = readFileSync(
        path.join(REPO, "packages/sdk/api/index.api.md"),
        "utf8",
      );
      for (const name of Object.keys(core)) {
        expect(report, name).not.toMatch(new RegExp(`\\b${name}\\b`));
      }
    },
  );
});
