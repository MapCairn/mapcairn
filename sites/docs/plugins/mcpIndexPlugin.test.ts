// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { DocPage } from "../scripts/markdownCopies";
import { MCP_INDEX_FILE, type McpIndex } from "../scripts/mcpIndex";
import { writeMcpIndex } from "./mcpIndexPlugin";

const THEMING: DocPage = {
  id: "guides/theming",
  title: "Theming",
  description: "Change the colours.",
  permalink: "/guides/theming/",
  copyPath: "guides/theming.md",
  body: "",
};

describe("writeMcpIndex", () => {
  it("writes each page with the sections of its built HTML", () => {
    const out = mkdtempSync(join(tmpdir(), "docs-mcp-index-"));
    mkdirSync(join(out, "guides", "theming"), { recursive: true });
    writeFileSync(
      join(out, "guides", "theming", "index.html"),
      '<html><body><article><h1>Theming</h1><p>Intro.</p><h2 id="accent">Accent</h2><p>Fills.</p></article></body></html>',
    );

    writeMcpIndex(out, [THEMING], "/");
    const index = JSON.parse(
      readFileSync(join(out, MCP_INDEX_FILE), "utf8"),
    ) as McpIndex;

    expect(index.pages.map((page) => page.path)).toEqual(["/guides/theming/"]);
    expect(index.sections).toEqual([
      { page: 0, heading: "", anchor: "", text: "Intro." },
      { page: 0, heading: "Accent", anchor: "accent", text: "Fills." },
    ]);
  });
});
