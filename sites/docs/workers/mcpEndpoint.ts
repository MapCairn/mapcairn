// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMcpHandler,
  readRequestBody,
} from "@modelcontextprotocol/server";
import { MCP_RESPONSE_HEADERS } from "../scripts/securityHeaders";
import { SITE_ORIGIN } from "../src/siteConfig";
import { type AssetsFetcher, docsIndexFor } from "./docsIndex";
import { createDocsMcpServer } from "./mcpServer";

/**
 * The largest request body the endpoint reads, in bytes. A tool call with a
 * query of the longest allowed length fits many times over.
 */
export const MAX_REQUEST_BYTES = 8 * 1024;

/** The only method the endpoint answers: it is stateless, so it opens no stream for GET. */
const ALLOWED_METHOD = "POST";

/** JSON-RPC error codes the endpoint answers with itself. */
const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INTERNAL_ERROR = -32603;

/**
 * Methods the endpoint refuses before the SDK sees them. A listen stream
 * waits for changes, and the documentation does not change while a deploy is
 * live, so it would only hold a connection open.
 */
const REFUSED_METHODS = new Set(["subscriptions/listen"]);

type RpcId = string | number | null;

/** A copy of an answer with the endpoint's headers added. */
function withHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(MCP_RESPONSE_HEADERS)) {
    headers.set(name, value);
  }
  headers.delete("Set-Cookie");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function rpcError(
  status: number,
  id: RpcId,
  code: number,
  message: string,
): Response {
  return withHeaders(
    Response.json({ jsonrpc: "2.0", id, error: { code, message } }, { status }),
  );
}

/**
 * Whether a request may come from where it says it does. A client that is not
 * a browser sends no `Origin`; a browser always does, and only a page on the
 * documentation site itself is allowed, so a page on another site cannot use
 * a visitor's browser to reach the endpoint (DNS rebinding included).
 */
function originAllowed(request: Request): boolean {
  const origin = request.headers.get("Origin");
  return origin === null || origin === SITE_ORIGIN;
}

function idOf(message: unknown): RpcId {
  const id = (message as { id?: unknown } | null)?.id;
  return typeof id === "string" || typeof id === "number" ? id : null;
}

/** Whether a message calls a method the endpoint refuses. */
function isRefused(message: unknown): boolean {
  return REFUSED_METHODS.has(
    (message as { method?: unknown } | null)?.method as string,
  );
}

function parsed(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

/**
 * Answers a request to `/mcp`: the documentation's read-only MCP server over
 * Streamable HTTP, stateless, with each request served by a new server. It
 * checks the method, the origin and the body's size before anything is
 * parsed, takes one JSON-RPC message for each body (no batch), refuses a
 * listen stream, answers anything that goes wrong with a JSON-RPC error that
 * gives no detail, and adds {@link MCP_RESPONSE_HEADERS} to every answer. It
 * writes nothing to a log and keeps nothing between requests, other than the
 * build's index (`docsIndexFor`).
 * @param request - The request.
 * @param assets - The Worker's static assets, which hold the index.
 */
export async function handleMcpRequest(
  request: Request,
  assets: AssetsFetcher,
): Promise<Response> {
  if (request.method !== ALLOWED_METHOD) {
    return withHeaders(
      new Response(null, { status: 405, headers: { Allow: ALLOWED_METHOD } }),
    );
  }
  if (!originAllowed(request)) {
    return rpcError(403, null, INVALID_REQUEST, "Origin not allowed");
  }
  try {
    return await answer(request, assets);
  } catch {
    return rpcError(500, null, INTERNAL_ERROR, "Internal error");
  }
}

/** Reads, checks and answers the body of a request that passed the gate. */
async function answer(
  request: Request,
  assets: AssetsFetcher,
): Promise<Response> {
  const body = await readRequestBody(request, MAX_REQUEST_BYTES);
  if (body.tooLarge) {
    return rpcError(413, null, INVALID_REQUEST, "Request body too large");
  }
  const message = parsed(body.text);
  if (!message.ok) {
    return rpcError(400, null, PARSE_ERROR, "Parse error");
  }
  if (Array.isArray(message.value)) {
    return rpcError(
      400,
      null,
      INVALID_REQUEST,
      "Batch requests are not supported",
    );
  }
  if (isRefused(message.value)) {
    return rpcError(
      200,
      idOf(message.value),
      METHOD_NOT_FOUND,
      "Method not found",
    );
  }
  const handler = createMcpHandler(
    () =>
      createDocsMcpServer(() =>
        docsIndexFor(assets, new URL(request.url).origin),
      ),
    {
      maxRequestBodySize: MAX_REQUEST_BYTES,
      keepAliveMs: 0,
      onerror: () => undefined,
    },
  );
  return withHeaders(
    await handler.fetch(request, { parsedBody: message.value }),
  );
}
