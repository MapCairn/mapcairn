// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type CallToolResult, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { DEFAULT_RESULT_LIMIT } from "../src/search/searchEngine";
import { SITE_ORIGIN } from "../src/siteConfig";
import type { DocsIndex } from "./docsIndex";

/** The longest query `search_docs` takes, in characters. */
export const MAX_QUERY_LENGTH = 200;

/** The most results `search_docs` returns. */
export const MAX_SEARCH_RESULTS = 20;

/** The longest path `read_page` takes, in characters. */
export const MAX_PATH_LENGTH = 200;

/** What every tool promises a client: it reads the documentation and nothing else. */
const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const NOT_A_PAGE =
  "No page has that path. list_pages gives the path of every page.";

function text(value: string): CallToolResult {
  return { content: [{ type: "text", text: value }] };
}

function failure(message: string): CallToolResult {
  return { ...text(message), isError: true };
}

/** The one answer to a tool that failed: it names no file, error or detail of the request. */
export const UNAVAILABLE = "The documentation is not available right now.";

/**
 * Runs a tool, and answers any failure with {@link UNAVAILABLE} alone, never
 * the error's own text, so nothing from inside the Worker reaches the answer.
 */
async function guarded(
  run: () => Promise<CallToolResult>,
): Promise<CallToolResult> {
  try {
    return await run();
  } catch {
    return failure(UNAVAILABLE);
  }
}

/**
 * The documentation's MCP server: three read-only tools over the build's page
 * index, search index and Markdown copies. A new server is made for every
 * request, so nothing is kept between them.
 * @param index - Gives the index, loaded on the first tool call that needs it.
 */
export function createDocsMcpServer(
  index: () => Promise<DocsIndex>,
): McpServer {
  const server = new McpServer(
    { name: "mapcairn-docs", version: "1.0.0" },
    {
      // The tools are fixed for the life of a deploy, so the list never changes.
      capabilities: { tools: { listChanged: false } },
      instructions:
        "The MapCairn documentation. Use search_docs to find a section, read_page to read a page as Markdown, and list_pages for every page and its path.",
    },
  );

  server.registerTool(
    "search_docs",
    {
      title: "Search the documentation",
      description:
        "Finds the sections of the MapCairn documentation that match a query, best first, with each page's title and path, the section's heading and anchor, and a short snippet.",
      inputSchema: z.object({
        query: z.string().trim().min(1).max(MAX_QUERY_LENGTH),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_SEARCH_RESULTS)
          .default(DEFAULT_RESULT_LIMIT),
      }),
      annotations: READ_ONLY,
    },
    ({ query, limit }) =>
      guarded(async () => {
        const results = (await index()).search(query, limit).map((hit) => ({
          ...hit,
          url: `${SITE_ORIGIN}${hit.path}${hit.anchor === "" ? "" : `#${hit.anchor}`}`,
        }));
        return text(JSON.stringify({ results }));
      }),
  );

  server.registerTool(
    "read_page",
    {
      title: "Read a documentation page",
      description: `Gives one page of the MapCairn documentation as Markdown. The path is a page's path as list_pages or search_docs give it, such as /guides/theming/. A page longer than the limit is cut, and the answer says so and gives the address of the whole page.`,
      inputSchema: z.object({
        path: z.string().min(1).max(MAX_PATH_LENGTH),
      }),
      annotations: READ_ONLY,
    },
    ({ path }) =>
      guarded(async () => {
        const page = await (await index()).read(path);
        if (page === undefined) {
          return failure(NOT_A_PAGE);
        }
        const note = page.truncated
          ? `\n\n[The page was cut here. The whole page is ${page.markdownUrl}]\n`
          : "";
        return text(`${page.text}${note}`);
      }),
  );

  server.registerTool(
    "list_pages",
    {
      title: "List the documentation pages",
      description:
        "Lists every page of the MapCairn documentation in the order of its sidebar, with each page's title, path and one-line description.",
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    () => guarded(async () => text(JSON.stringify((await index()).pages()))),
  );

  return server;
}
