// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readBlogPages } from "./markdownCopiesPlugin";

/** A blog folder holding the named files, each with front matter from the given lines. */
function blogWith(files: Record<string, string[]>): string {
  const dir = mkdtempSync(join(tmpdir(), "docs-blog-"));
  for (const [name, extra] of Object.entries(files)) {
    const front = ["title: A post", "description: What it says.", ...extra];
    writeFileSync(join(dir, name), `---\n${front.join("\n")}\n---\n\nText.\n`);
  }
  return dir;
}

describe("readBlogPages", () => {
  it("leaves a draft and an unlisted post out, because the framework does not publish them", () => {
    const dir = blogWith({
      "2026-01-01-shown.md": ["slug: shown"],
      "2026-01-02-draft.md": ["slug: draft", "draft: true"],
      "2026-01-03-unlisted.md": ["slug: unlisted", "unlisted: true"],
      "2026-01-04-not-a-draft.md": ["slug: not-a-draft", "draft: false"],
    });
    expect(readBlogPages(dir).map((page) => page.permalink)).toEqual([
      "/blog/not-a-draft/",
      "/blog/shown/",
    ]);
  });

  it("fails on a post it cannot read, rather than giving it no copy", () => {
    expect(() =>
      readBlogPages(blogWith({ "2026-01-01-post.mdx": ["slug: post"] })),
    ).toThrow(/2026-01-01-post\.mdx/);
    const dir = blogWith({});
    mkdirSync(join(dir, "2026-01-01-folder"));
    writeFileSync(
      join(dir, "2026-01-01-folder", "index.md"),
      "---\ntitle: T\ndescription: D\n---\n",
    );
    expect(() => readBlogPages(dir)).toThrow(/2026-01-01-folder/);
  });

  it("ignores files that are not posts, such as the authors file", () => {
    const dir = blogWith({ "2026-01-01-shown.md": ["slug: shown"] });
    writeFileSync(join(dir, "authors.yml"), "a:\n  name: A\n");
    expect(readBlogPages(dir)).toHaveLength(1);
  });
});
