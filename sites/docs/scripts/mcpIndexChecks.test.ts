// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseDocSource } from "./markdownCopies";
import { buildMcpIndex, MCP_INDEX_FILE } from "./mcpIndex";
import { mcpIndexFindings } from "./mcpIndexChecks";

const THEMING = parseDocSource(
  "guides/theming",
  "---\ntitle: Theming\ndescription: Colours.\n---\n# Theming\n",
);
const MEMBER = parseDocSource(
  "api/core/BASEMAPS",
  "---\ntitle: BASEMAPS\ndescription: Basemaps.\n---\n# BASEMAPS\n",
);

const GOOD = buildMcpIndex([THEMING, MEMBER], "/", (page) => [
  {
    id: page.permalink,
    url: page.permalink,
    page: page.title,
    heading: "",
    text: "Text.",
  },
]);

describe("mcpIndexFindings", () => {
  let build = "";

  afterEach(() => {
    rmSync(build, { recursive: true, force: true });
  });

  function writeBuild(index: unknown): string {
    build = mkdtempSync(join(tmpdir(), "mcp-index-"));
    if (index !== undefined) {
      writeFileSync(join(build, MCP_INDEX_FILE), JSON.stringify(index));
    }
    return build;
  }

  it("finds nothing wrong with a complete index", () => {
    expect(mcpIndexFindings(writeBuild(GOOD), [THEMING, MEMBER])).toEqual([]);
  });

  it("fails when the index is missing", () => {
    expect(mcpIndexFindings(writeBuild(undefined), [THEMING])).toEqual([
      `${MCP_INDEX_FILE} is missing or is not valid JSON.`,
    ]);
  });

  it("fails when the index holds no pages or no sections", () => {
    expect(
      mcpIndexFindings(writeBuild({ pages: [], sections: [] }), []),
    ).toEqual([
      `${MCP_INDEX_FILE} holds no pages.`,
      `${MCP_INDEX_FILE} holds no sections.`,
    ]);
  });

  it("fails when a page of the sidebar is not in the index", () => {
    const partial = { ...GOOD, pages: GOOD.pages.slice(0, 1) };

    expect(mcpIndexFindings(writeBuild(partial), [THEMING, MEMBER])).toEqual([
      `${MCP_INDEX_FILE} has no entry for /api/core/BASEMAPS/.`,
    ]);
  });

  it("fails when the index is over its ceiling", () => {
    expect(mcpIndexFindings(writeBuild(GOOD), [THEMING, MEMBER], 10)).toEqual([
      expect.stringMatching(
        new RegExp(
          `^${MCP_INDEX_FILE} is \\d+ bytes, over the ceiling of 10\\.$`,
        ),
      ),
    ]);
  });
});
