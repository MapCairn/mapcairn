// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { areaOf, copyText } from "../scripts/markdownCopies";
import { readBlogPages } from "./markdownCopiesPlugin";

const BLOG = join(fileURLToPath(new URL("..", import.meta.url)), "blog");
const CONTEXT = {
  origin: "https://docs.mapcairn.org",
  baseUrl: "/",
  version: "0.6.0",
  title: "MapCairn documentation",
  tagline: "Mark the way.",
};

it("reads every post of the blog as a page, newest first, at its address under /blog/", () => {
  const pages = readBlogPages(BLOG);
  const permalinks = pages.map((page) => page.permalink);
  expect(permalinks).toContain("/blog/mapcairn-0-6-0/");
  expect(permalinks).toContain("/blog/what-mapcairn-is/");
  const ids = pages.map((page) => page.id);
  expect(ids).toEqual([...ids].sort().reverse());
  for (const page of pages) {
    expect(page.permalink.startsWith("/blog/")).toBe(true);
    expect(page.copyPath).toBe(`blog/${page.permalink.split("/")[2]}.md`);
    expect(areaOf(page.id)).toBe("blog");
  }
});

it("starts a post's copy with its title and leaves the excerpt marker out", () => {
  const pages = readBlogPages(BLOG);
  for (const page of pages) {
    const text = copyText(page, pages, CONTEXT);
    expect(text.startsWith(`# ${page.title}\n`)).toBe(true);
    expect(text).not.toContain("truncate");
  }
});
