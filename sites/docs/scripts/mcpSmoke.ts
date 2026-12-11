// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { SITE_ORIGIN } from "../src/siteConfig";
import type { AssetsFetcher } from "../workers/docsIndex";
import { handleMcpRequest } from "../workers/mcpEndpoint";

const BUILD = fileURLToPath(new URL("../build", import.meta.url));

/** The word the build's smoke check searches for: every build has a theming guide. */
const SMOKE_QUERY = "theming";

/** The number of tools the server offers. */
const EXPECTED_TOOLS = 3;

/**
 * An assets binding over a build folder on disk, as the Worker's own binding
 * serves it: a file of the folder by its path, and 404 for anything else,
 * including a path that would leave the folder.
 * @param build - The build folder.
 */
export function buildFolderAssets(build: string): AssetsFetcher {
  const root = resolve(build);
  return {
    async fetch(request: Request): Promise<Response> {
      const file = resolve(
        join(root, decodeURIComponent(new URL(request.url).pathname)),
      );
      if (!file.startsWith(`${root}${sep}`)) {
        return new Response("Not found", { status: 404 });
      }
      try {
        return new Response(await readFile(file));
      } catch {
        return new Response("Not found", { status: 404 });
      }
    },
  };
}

interface RpcReply {
  readonly result?: {
    readonly tools?: readonly unknown[];
    readonly isError?: boolean;
    readonly content?: readonly { readonly text: string }[];
  };
}

async function rpc(
  assets: AssetsFetcher,
  method: string,
  params: Record<string, unknown>,
): Promise<RpcReply> {
  const response = await handleMcpRequest(
    new Request(`${SITE_ORIGIN}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-11-25",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
    assets,
  );
  const text = await response.text();
  const data = text
    .split("\n")
    .find((line) => line.startsWith("data: "))
    ?.slice("data: ".length);
  return JSON.parse(data ?? text) as RpcReply;
}

/**
 * What is wrong when the MCP endpoint's handler, run locally over a build
 * folder, lists its tools and searches once: the check a maintainer runs
 * with `pnpm --filter @mapcairn/docs run mcp:smoke`, and the build runs too.
 * It sends nothing over the network.
 * @param build - The build folder.
 * @param query - The words to search for.
 */
export async function mcpSmokeFindings(
  build: string,
  query: string = SMOKE_QUERY,
): Promise<string[]> {
  const assets = buildFolderAssets(build);
  const findings: string[] = [];
  const tools = (await rpc(assets, "tools/list", {})).result?.tools ?? [];
  if (tools.length !== EXPECTED_TOOLS) {
    findings.push(
      `tools/list gave ${tools.length} tools, not ${EXPECTED_TOOLS}.`,
    );
  }
  const searched = (
    await rpc(assets, "tools/call", {
      name: "search_docs",
      arguments: { query },
    })
  ).result;
  const text = searched?.content?.map((part) => part.text).join("") ?? "";
  if (searched?.isError === true) {
    findings.push(`search_docs failed: ${text.trim()}`);
  } else if (
    (JSON.parse(text) as { results: unknown[] }).results.length === 0
  ) {
    findings.push(`search_docs found nothing for "${query}".`);
  }
  return findings;
}

async function main(): Promise<void> {
  const findings = await mcpSmokeFindings(BUILD);
  for (const finding of findings) {
    console.error(finding);
  }
  if (findings.length > 0) {
    process.exit(1);
  }
  console.log(
    `MCP endpoint checked over the build: ${EXPECTED_TOOLS} tools listed, and a search for "${SMOKE_QUERY}" found sections.`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  void main();
}
