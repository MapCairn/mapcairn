// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { DocPage } from "./markdownCopies";
import { MCP_INDEX_CEILING, MCP_INDEX_FILE, type McpIndex } from "./mcpIndex";

function readIndex(file: string): Partial<McpIndex> | null {
  try {
    const data: unknown = JSON.parse(readFileSync(file, "utf8"));
    return typeof data === "object" && data !== null ? data : null;
  } catch {
    return null;
  }
}

/**
 * What is wrong with the built MCP index: missing, empty, without a page of
 * the sidebar, or over its ceiling. It is apart from `mcpIndex.ts` because it
 * reads files, and the Worker imports that module.
 * @param build - The build folder.
 * @param pages - Every page of the sidebar.
 * @param ceiling - The most bytes the file may hold.
 */
export function mcpIndexFindings(
  build: string,
  pages: readonly DocPage[],
  ceiling: number = MCP_INDEX_CEILING,
): string[] {
  const file = join(build, MCP_INDEX_FILE);
  const index = readIndex(file);
  if (index === null) {
    return [`${MCP_INDEX_FILE} is missing or is not valid JSON.`];
  }
  const findings: string[] = [];
  const indexed = new Set((index.pages ?? []).map((page) => page.path));
  if (indexed.size === 0) {
    findings.push(`${MCP_INDEX_FILE} holds no pages.`);
  }
  if ((index.sections ?? []).length === 0) {
    findings.push(`${MCP_INDEX_FILE} holds no sections.`);
  }
  for (const page of pages) {
    if (!indexed.has(page.permalink)) {
      findings.push(`${MCP_INDEX_FILE} has no entry for ${page.permalink}.`);
    }
  }
  const bytes = statSync(file).size;
  if (bytes > ceiling) {
    findings.push(
      `${MCP_INDEX_FILE} is ${bytes} bytes, over the ceiling of ${ceiling}.`,
    );
  }
  return findings;
}
