// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/** The text of the link on each docs page that opens the page's Markdown copy. */
export const VIEW_AS_MARKDOWN_LABEL = "View as Markdown";

/** The text of the footer link to the index of Markdown copies and the MCP server. */
export const LLMS_LABEL = "LLMs";

/** The file, under the base path, that indexes the Markdown copies and names the MCP server. */
export const LLMS_FILE = "llms.txt";

/**
 * Where a page's Markdown copy is: the page's address without its trailing
 * slash, then `.md`, and `/index.md` for the front page. The build writes the
 * copies there and the page's link reads them there, and the two share this
 * one rule. It takes a pathname as the router gives it and returns the copy
 * beside it, keeping any dots (`/changelog/0.1.0/`) and any base path it holds.
 * @param pathname - A page's pathname, with or without its trailing slash.
 */
export function markdownCopyPath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/index.md" : `${trimmed}.md`;
}
