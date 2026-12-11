// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type DocPage, isListedInIndex } from "./markdownCopies";
import type { SearchRecord } from "./searchRecords";

/** The file the MCP endpoint reads, in the build folder. */
export const MCP_INDEX_FILE = "mcp-index.json";

/**
 * The most bytes the MCP index may hold. The Worker parses and prepares the
 * whole file once on each Worker instance, inside the 10 ms of CPU time the
 * Workers Free plan gives a request, so its size is the cost of that first
 * call; the ceiling stops it growing unnoticed. A build of 1,184 pages wrote
 * about 1.4 MB, which Node parsed in about 1.5 ms.
 */
export const MCP_INDEX_CEILING = 1_600_000;

/**
 * The most characters of a section's text the index keeps. A search matches a
 * section's heading, its page's title and the start of its text, and the
 * snippet comes from that start; `read_page` reads the whole page. Most
 * sections are shorter than this, and a few run to tens of thousands of
 * characters, which would make the index several times larger.
 */
export const MCP_SECTION_CHARACTERS = 300;

/** A page, as the MCP endpoint knows it. */
export interface McpIndexPage {
  readonly title: string;
  /** The page's address on the site, such as `/guides/theming/`. */
  readonly path: string;
  /** The page's description, empty for a page `llms.txt` does not list, which no tool describes. */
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

/** The start of a section's text, cut at the last space within {@link MCP_SECTION_CHARACTERS}. */
function startOf(text: string): string {
  if (text.length <= MCP_SECTION_CHARACTERS) {
    return text;
  }
  const head = text.slice(0, MCP_SECTION_CHARACTERS + 1);
  const space = head.lastIndexOf(" ");
  return space > 0 ? head.slice(0, space) : head.slice(0, -1);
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
    pages: pages.map((page) => {
      const listed = isListedInIndex(page.id);
      return {
        title: page.title,
        path: page.permalink,
        description: listed ? page.description : "",
        copy: `${baseUrl}${page.copyPath}`,
        listed,
      };
    }),
    sections: pages.flatMap((page, place) =>
      sectionsOf(page).map((record) => ({
        page: place,
        heading: record.heading,
        anchor: anchorOf(record.url),
        text: startOf(record.text),
      })),
    ),
  };
}
