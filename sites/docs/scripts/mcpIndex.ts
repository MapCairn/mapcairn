// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type DocPage, isListedInIndex } from "./markdownCopies";
import type { SearchRecord } from "./searchRecords";

/** The file the MCP endpoint reads, in the build folder. */
export const MCP_INDEX_FILE = "mcp-index.json";

/**
 * The most bytes the MCP index may hold. The Worker reads and scans the whole
 * file, so its size is the cost of the first tool call on each Worker
 * instance; the ceiling stops it growing unnoticed. A build of 1,184 pages
 * wrote about 2.6 MB, most of it the text of the API reference.
 */
export const MCP_INDEX_CEILING = 3_000_000;

/** A page, as the MCP endpoint knows it. */
export interface McpIndexPage {
  readonly title: string;
  /** The page's address on the site, such as `/guides/theming/`. */
  readonly path: string;
  readonly description: string;
  /** The address of the page's Markdown copy on the site. */
  readonly copy: string;
  /** Whether `llms.txt` lists the page, which `list_pages` follows. */
  readonly listed: boolean;
}

/** A section of a page: its introduction or one heading's text. */
export interface McpIndexSection {
  /** The page's place in {@link McpIndex.pages}. */
  readonly page: number;
  /** The heading, empty for a page's introduction. */
  readonly heading: string;
  /** The heading's anchor, without `#`, empty for an introduction. */
  readonly anchor: string;
  readonly text: string;
}

/** The MCP endpoint's index: every page, and every section to search. */
export interface McpIndex {
  readonly pages: readonly McpIndexPage[];
  readonly sections: readonly McpIndexSection[];
}

/** The anchor of a section's URL, without the `~n` the search index adds to a repeated one. */
function anchorOf(url: string): string {
  const hash = url.indexOf("#");
  return hash === -1 ? "" : url.slice(hash + 1).replace(/~\d+$/, "");
}

/**
 * Builds the MCP index from the pages the llms files are written from, in
 * sidebar order, and the sections of each built page.
 * @param pages - Every page, in sidebar order.
 * @param baseUrl - The site's base path, with both slashes.
 * @param sectionsOf - The sections of a page's built HTML.
 */
export function buildMcpIndex(
  pages: readonly DocPage[],
  baseUrl: string,
  sectionsOf: (page: DocPage) => readonly SearchRecord[],
): McpIndex {
  return {
    pages: pages.map((page) => ({
      title: page.title,
      path: page.permalink,
      description: page.description,
      copy: `${baseUrl}${page.copyPath}`,
      listed: isListedInIndex(page.id),
    })),
    sections: pages.flatMap((page, place) =>
      sectionsOf(page).map((record) => ({
        page: place,
        heading: record.heading,
        anchor: anchorOf(record.url),
        text: record.text,
      })),
    ),
  };
}
