// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { SITE_ORIGIN } from "../src/siteConfig";
import { docsIndexFor, loadDocsIndex, MAX_QUERY_TERMS } from "./docsIndex";
import { fakeAssets, SAMPLE_FILES } from "./fakeAssets";

describe("loadDocsIndex", () => {
  it("lists the pages llms.txt lists, in sidebar order, with their title, path and description", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));

    expect(index.pages()).toEqual([
      {
        title: "Choose a basemap",
        path: "/tasks/choose-a-basemap/",
        description: "Let people pick a basemap.",
      },
      {
        title: "Theming",
        path: "/guides/theming/",
        description: "Change the colours of the chrome.",
      },
    ]);
  });

  it("finds a section and gives its page, heading, anchor and a snippet", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));

    const [hit] = index.search("picker credits", 5);

    expect(hit).toEqual({
      title: "Choose a basemap",
      heading: "Add a picker",
      path: "/tasks/choose-a-basemap/",
      anchor: "add-a-picker",
      snippet:
        "The picker lists every basemap you offer and shows its credits.",
    });
  });

  it("searches every page, including those llms.txt does not list", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));

    expect(index.search("built-in", 5).map((hit) => hit.path)).toEqual([
      "/api/core/BASEMAPS/",
    ]);
  });

  it("gives only sections with every word when there are some, a heading match before a body match", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));

    expect(index.search("picker basemap", 5).map((hit) => hit.path)).toEqual([
      "/tasks/choose-a-basemap/",
      "/api/core/BASEMAPS/",
    ]);
  });

  it("puts a section whose heading is the query first", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));

    expect(index.search("Accent", 5)[0]?.heading).toBe("Accent");
    expect(index.search("basemaps", 5)[0]?.title).toBe("BASEMAPS");
  });

  it("gives sections with only some of the words when none has all of them", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));

    expect(index.search("accent nowhere", 5).map((hit) => hit.heading)).toEqual(
      ["Accent"],
    );
  });

  it("searches for the first distinct words of a query only, up to the cap, which bounds the work of one search", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));
    const filler = Array.from(
      { length: MAX_QUERY_TERMS },
      (_, word) => `nowhere${word}`,
    );

    expect(index.search([...filler, "accent"].join(" "), 5)).toEqual([]);
    expect(
      index
        .search([...filler.slice(1), "accent"].join(" "), 5)
        .map((hit) => hit.heading),
    ).toEqual(["Accent"]);
  });

  it("counts a repeated word once towards the cap", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));
    const repeated = Array.from(
      { length: MAX_QUERY_TERMS * 2 },
      () => "nowhere",
    );

    expect(
      index
        .search([...repeated, "accent"].join(" "), 5)
        .map((hit) => hit.heading),
    ).toEqual(["Accent"]);
  });

  it("finds nothing for a query with no words", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));

    expect(index.search(" ?! ", 5)).toEqual([]);
  });

  it("gives an empty anchor for a page's introduction", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));

    const hit = index
      .search("basemap", 5)
      .find((found) => found.heading === "");

    expect(hit).toMatchObject({ anchor: "" });
  });

  it("returns no more results than the limit", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));

    expect(index.search("basemap", 1)).toHaveLength(1);
  });

  it("reads a page's Markdown copy by its path, with or without the closing slash", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));

    expect(await index.read("/guides/theming/")).toEqual({
      title: "Theming",
      path: "/guides/theming/",
      markdownUrl: `${SITE_ORIGIN}/guides/theming.md`,
      text: "# Theming\n\nChange the accent.\n",
      truncated: false,
    });
    expect((await index.read("/guides/theming"))?.path).toBe(
      "/guides/theming/",
    );
  });

  it("reads a page llms.txt does not list", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));

    expect((await index.read("/api/core/BASEMAPS/"))?.text).toContain(
      "Every built-in basemap.",
    );
  });

  it.each([
    "/guides/../mcp-index.json",
    "/mcp-index.json",
    "/guides/theming.md",
    "../guides/theming/",
    "/guides/theming/?x=1",
    "https://example.com/guides/theming/",
    "",
  ])(
    "reads nothing for %j, which is not the path of a page, and fetches nothing for it",
    async (path) => {
      const assets = fakeAssets(SAMPLE_FILES);
      const index = await loadDocsIndex(assets);
      const before = assets.requested.length;

      expect(await index.read(path)).toBeUndefined();
      expect(assets.requested).toHaveLength(before);
    },
  );

  it("cuts a long page at the end of the last whole line that fits, and says it was cut", async () => {
    const index = await loadDocsIndex(fakeAssets(SAMPLE_FILES));

    const page = await index.read("/guides/theming/", 14);

    expect(page).toMatchObject({ text: "# Theming\n\n", truncated: true });
  });

  it("cuts a page with no line break in the limit at the limit, never inside a character", async () => {
    const index = await loadDocsIndex(
      fakeAssets({ ...SAMPLE_FILES, "/guides/theming.md": "ab😀cd" }),
    );

    expect((await index.read("/guides/theming/", 3))?.text).toBe("ab");
  });

  it("fails clearly when the build has no index", async () => {
    await expect(loadDocsIndex(fakeAssets({}))).rejects.toThrow(
      "The documentation index is not available.",
    );
  });

  it("fails clearly when a page's copy is missing", async () => {
    const { "/guides/theming.md": _, ...files } = SAMPLE_FILES;
    const index = await loadDocsIndex(fakeAssets(files));

    await expect(index.read("/guides/theming/")).rejects.toThrow(
      "The page's Markdown copy is not available.",
    );
  });
});

describe("docsIndexFor", () => {
  it("loads the index once for each assets binding", async () => {
    const assets = fakeAssets(SAMPLE_FILES);

    await docsIndexFor(assets);
    await docsIndexFor(assets);

    expect(assets.requested).toEqual(["/mcp-index.json"]);
  });

  it("tries again after a failed load", async () => {
    const files: Record<string, string> = {};
    const assets = fakeAssets(files);
    await expect(docsIndexFor(assets)).rejects.toThrow();

    Object.assign(files, SAMPLE_FILES);

    await expect(docsIndexFor(assets)).resolves.toBeDefined();
  });
});
