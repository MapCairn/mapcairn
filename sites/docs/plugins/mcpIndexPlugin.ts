// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { LoadContext, Plugin } from "@docusaurus/types";
import type { DocPage } from "../scripts/markdownCopies";
import { buildMcpIndex, MCP_INDEX_FILE } from "../scripts/mcpIndex";
import { extractRecords } from "../scripts/searchRecords";
import { readDocPages } from "./markdownCopiesPlugin";

/**
 * Writes the MCP endpoint's index into a finished build: the pages the llms
 * files are written from, and the sections of each one's built HTML, read
 * the same way as the search box's index.
 * @param outDir - The build folder.
 * @param pages - Every page, in sidebar order.
 * @param baseUrl - The site's base path, with both slashes.
 */
export function writeMcpIndex(
  outDir: string,
  pages: readonly DocPage[],
  baseUrl: string,
): void {
  const index = buildMcpIndex(pages, baseUrl, (page) =>
    extractRecords(
      readFileSync(join(outDir, page.permalink.slice(1), "index.html"), "utf8"),
      page.permalink,
    ),
  );
  writeFileSync(join(outDir, MCP_INDEX_FILE), JSON.stringify(index));
}

/** The Docusaurus plugin that runs {@link writeMcpIndex} after the build. */
export default function mcpIndexPlugin({
  siteDir,
  siteConfig,
}: LoadContext): Plugin {
  return {
    name: "mapcairn-mcp-index",
    postBuild({ outDir }) {
      writeMcpIndex(
        outDir,
        readDocPages(join(siteDir, "docs")),
        siteConfig.baseUrl,
      );
    },
  };
}
