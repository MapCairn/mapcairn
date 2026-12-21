// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { SearchRecord } from "../scripts/searchRecords";
import { SEARCH_INDEX_FILE, writeSearchIndex } from "./searchIndexPlugin";

const page = (title: string, body: string): string =>
  `<html><body><article><header><h1>${title}</h1></header><p>${body}</p></article></body></html>`;

describe("writeSearchIndex", () => {
  const out = mkdtempSync(join(tmpdir(), "docs-search-"));
  writeFileSync(join(out, "index.html"), page("Get started", "Install it."));
  mkdirSync(join(out, "guides"));
  writeFileSync(join(out, "guides", "index.html"), page("Guides", "Many."));
  writeFileSync(join(out, "404.html"), page("Page not found", "Gone."));
  mkdirSync(join(out, "hidden"));
  writeFileSync(
    join(out, "hidden", "index.html"),
    `<html><head><meta name="robots" content="noindex, nofollow"></head>${page("Unlisted", "Not for the list.")}</html>`,
  );
  mkdirSync(join(out, "api"));
  writeFileSync(
    join(out, "api", "index.html"),
    `<html><head><meta name="robots" content="noindex, follow"></head>${page("Symbol", "Kept for the site's search.")}</html>`,
  );
  const count = writeSearchIndex(out, "/docs/");
  const records = JSON.parse(
    readFileSync(join(out, SEARCH_INDEX_FILE), "utf8"),
  ) as SearchRecord[];

  it("writes one record per section of every page and returns how many", () => {
    expect(count).toBe(3);
    expect(records.map((record) => record.url).sort()).toEqual([
      "/docs/",
      "/docs/api/",
      "/docs/guides/",
    ]);
  });

  it("leaves a page that asks not to be indexed out, as an unlisted post does", () => {
    expect(records.some((record) => record.page === "Unlisted")).toBe(false);
  });

  it("keeps a page that is only kept from search engines, as a symbol page is", () => {
    expect(records.some((record) => record.page === "Symbol")).toBe(true);
  });

  it("leaves the not-found page out of the index", () => {
    expect(records.some((record) => record.page === "Page not found")).toBe(
      false,
    );
  });
});
