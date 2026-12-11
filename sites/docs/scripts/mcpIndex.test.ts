// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import type { DocPage } from "./markdownCopies";
import { buildMcpIndex, MCP_SECTION_CHARACTERS } from "./mcpIndex";
import type { SearchRecord } from "./searchRecords";

function page(id: string, permalink: string): DocPage {
  return {
    id,
    title: `Title of ${id}`,
    description: `About ${id}`,
    permalink,
    copyPath: `${permalink.slice(1, -1)}.md`,
    body: "",
  };
}

const THEMING = page("guides/theming", "/guides/theming/");
const MEMBER = page("api/core/BASEMAPS", "/api/core/BASEMAPS/");

function record(url: string, heading: string, text: string): SearchRecord {
  return { id: url, url, page: "ignored", heading, text };
}

const SECTIONS: Record<string, SearchRecord[]> = {
  "guides/theming": [
    record("/guides/theming/", "", "Change the colours."),
    record("/guides/theming/#accent", "Accent", "The accent fills controls."),
    record("/guides/theming/#accent~1", "Accent", "A second heading."),
  ],
  "api/core/BASEMAPS": [record("/api/core/BASEMAPS/", "", "Every basemap.")],
};

describe("buildMcpIndex", () => {
  const index = buildMcpIndex(
    [THEMING, MEMBER],
    "/",
    (doc) => SECTIONS[doc.id] ?? [],
  );

  it("lists every page with its path, the path of its Markdown copy, and whether llms.txt lists it", () => {
    expect(index.pages).toEqual([
      {
        title: "Title of guides/theming",
        path: "/guides/theming/",
        description: "About guides/theming",
        copy: "/guides/theming.md",
        listed: true,
      },
      {
        title: "Title of api/core/BASEMAPS",
        path: "/api/core/BASEMAPS/",
        description: "",
        copy: "/api/core/BASEMAPS.md",
        listed: false,
      },
    ]);
  });

  it("keeps each section with its page's place in the list, its heading and its anchor", () => {
    expect(index.sections).toEqual([
      { page: 0, heading: "", anchor: "", text: "Change the colours." },
      {
        page: 0,
        heading: "Accent",
        anchor: "accent",
        text: "The accent fills controls.",
      },
      {
        page: 0,
        heading: "Accent",
        anchor: "accent",
        text: "A second heading.",
      },
      { page: 1, heading: "", anchor: "", text: "Every basemap." },
    ]);
  });

  it("keeps the start of a long section's text only, cut at a space within the cap", () => {
    const long = `${"word ".repeat(MCP_SECTION_CHARACTERS)}end`;
    const [section] = buildMcpIndex([THEMING], "/", () => [
      record("/guides/theming/", "", long),
    ]).sections;
    const text = section?.text ?? "";

    expect(text.length).toBeLessThanOrEqual(MCP_SECTION_CHARACTERS);
    expect(text.length).toBeGreaterThan(MCP_SECTION_CHARACTERS - 6);
    expect(text.endsWith("word")).toBe(true);
  });

  it("cuts a long run with no space at the cap", () => {
    const [section] = buildMcpIndex([THEMING], "/", () => [
      record("/guides/theming/", "", "x".repeat(MCP_SECTION_CHARACTERS * 2)),
    ]).sections;

    expect(section?.text).toBe("x".repeat(MCP_SECTION_CHARACTERS));
  });
});
