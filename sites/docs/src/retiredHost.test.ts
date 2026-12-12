// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** Every Markdown file under a folder, by path. */
function markdownIn(folder: string): string[] {
  return readdirSync(join(ROOT, folder), {
    recursive: true,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => join(entry.parentPath, entry.name));
}

/** The documents people read and the packages publish: the guides, the blog and each package's README. */
const PUBLISHED = [
  ...markdownIn("sites/docs/docs/guides"),
  ...markdownIn("sites/docs/blog"),
  ...readdirSync(join(ROOT, "packages")).map((name) =>
    join(ROOT, "packages", name, "README.md"),
  ),
  join(ROOT, "README.md"),
];

it("names no page on the retired hostname in a published document", () => {
  const stale = PUBLISHED.flatMap((file) => {
    try {
      return /\bhttps?:\/\/(?:www\.|docs\.|storybook\.)?mapcairn\.com\b/.test(
        readFileSync(file, "utf8"),
      )
        ? [file.replace(ROOT, "")]
        : [];
    } catch {
      return [];
    }
  });
  expect(stale).toEqual([]);
});
