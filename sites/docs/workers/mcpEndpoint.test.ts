// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  CLIENT_CAPABILITIES_META_KEY,
  PROTOCOL_VERSION_META_KEY,
  SERVER_INFO_META_KEY,
} from "@modelcontextprotocol/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SITE_ORIGIN } from "../src/siteConfig";
import { fakeAssets, SAMPLE_FILES } from "./fakeAssets";
import { handleMcpRequest, MAX_REQUEST_BYTES } from "./mcpEndpoint";
import { UNAVAILABLE } from "./mcpServer";

const ENDPOINT = `${SITE_ORIGIN}/mcp`;
/** The protocol revision most clients send, served by the SDK's stateless legacy path. */
const CLIENT_PROTOCOL = "2025-11-25";
/** The current revision of the protocol, with its per-request envelope. */
const MODERN_PROTOCOL = "2026-07-28";

interface RpcReply {
  readonly jsonrpc: "2.0";
  readonly id: number | string | null;
  readonly result?: Record<string, unknown>;
  readonly error?: { readonly code: number; readonly message: string };
}

function post(body: string, headers: Record<string, string> = {}): Request {
  return new Request(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": CLIENT_PROTOCOL,
      ...headers,
    },
    body,
  });
}

function rpc(method: string, params?: unknown, id = 1): Request {
  return post(JSON.stringify({ jsonrpc: "2.0", id, method, params }));
}

/** The JSON-RPC message of a reply, sent as JSON or as one SSE event. */
async function replyOf(response: Response): Promise<RpcReply> {
  const text = await response.text();
  const data = text
    .split("\n")
    .find((line) => line.startsWith("data: "))
    ?.slice("data: ".length);
  return JSON.parse(data ?? text) as RpcReply;
}

async function call(method: string, params?: unknown): Promise<RpcReply> {
  return replyOf(
    await handleMcpRequest(rpc(method, params), fakeAssets(SAMPLE_FILES)),
  );
}

interface ToolResult {
  readonly isError?: boolean;
  readonly content: readonly { readonly type: string; readonly text: string }[];
}

async function callTool(name: string, args: unknown): Promise<ToolResult> {
  const reply = await call("tools/call", { name, arguments: args });
  return reply.result as unknown as ToolResult;
}

function textOf(result: ToolResult): string {
  return result.content.map((part) => part.text).join("");
}

const INITIALIZE = {
  protocolVersion: CLIENT_PROTOCOL,
  capabilities: {},
  clientInfo: { name: "test-client", version: "1.0.0" },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the protocol", () => {
  it("initialises with the documentation server's name and a tools capability", async () => {
    const reply = await call("initialize", INITIALIZE);

    expect(reply.result).toMatchObject({
      protocolVersion: CLIENT_PROTOCOL,
      serverInfo: { name: "mapcairn-docs" },
      capabilities: { tools: { listChanged: false } },
    });
  });

  it("answers ping", async () => {
    expect((await call("ping")).result).toEqual({});
  });

  it("lists three read-only tools", async () => {
    const reply = await call("tools/list");
    const tools = reply.result?.tools as {
      name: string;
      annotations: Record<string, boolean>;
    }[];

    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "list_pages",
      "read_page",
      "search_docs",
    ]);
    for (const tool of tools) {
      expect(tool.annotations).toMatchObject({
        readOnlyHint: true,
        openWorldHint: false,
      });
    }
  });

  it("answers an unknown method with a JSON-RPC error", async () => {
    expect((await call("resources/delete")).error?.code).toBe(-32601);
  });
});

describe(`the current protocol revision, ${MODERN_PROTOCOL}`, () => {
  /** A request of the current revision: its envelope in `_meta` and the method in a header. */
  function modern(
    method: string,
    params: Record<string, unknown> = {},
  ): Request {
    const name: Record<string, string> =
      typeof params.name === "string" ? { "Mcp-Name": params.name } : {};
    return post(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method,
        params: {
          ...params,
          _meta: {
            [PROTOCOL_VERSION_META_KEY]: MODERN_PROTOCOL,
            [CLIENT_CAPABILITIES_META_KEY]: {},
          },
        },
      }),
      {
        "MCP-Protocol-Version": MODERN_PROTOCOL,
        "Mcp-Method": method,
        ...name,
      },
    );
  }

  async function modernReply(
    method: string,
    params?: Record<string, unknown>,
  ): Promise<RpcReply> {
    return replyOf(
      await handleMcpRequest(modern(method, params), fakeAssets(SAMPLE_FILES)),
    );
  }

  it("answers discovery with the revision, the server's name and no list changes", async () => {
    expect((await modernReply("server/discover")).result).toMatchObject({
      supportedVersions: [MODERN_PROTOCOL],
      capabilities: { tools: { listChanged: false } },
      _meta: { [SERVER_INFO_META_KEY]: { name: "mapcairn-docs" } },
    });
  });

  it("lists the tools and calls one", async () => {
    const listed = await modernReply("tools/list");
    const called = await modernReply("tools/call", {
      name: "search_docs",
      arguments: { query: "accent" },
    });

    expect(listed.result?.tools).toHaveLength(3);
    expect(
      JSON.parse(textOf(called.result as unknown as ToolResult)).results[0]
        .heading,
    ).toBe("Accent");
  });
});

describe("the tools", () => {
  it("read the static files on the origin the request came to, as a local dev server or a preview needs", async () => {
    const assets = fakeAssets(SAMPLE_FILES);
    const request = new Request("http://127.0.0.1:4521/mcp", {
      method: "POST",
      headers: rpc("ping").headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "read_page", arguments: { path: "/guides/theming/" } },
      }),
    });

    const reply = await replyOf(await handleMcpRequest(request, assets));

    expect((reply.result as unknown as ToolResult).isError).toBeUndefined();
    expect(assets.origins).toEqual([
      "http://127.0.0.1:4521",
      "http://127.0.0.1:4521",
    ]);
  });

  it("search_docs gives the title, path, anchor and a snippet of each section found", async () => {
    const found = JSON.parse(
      textOf(await callTool("search_docs", { query: "picker credits" })),
    );

    expect(found.results[0]).toEqual({
      title: "Choose a basemap",
      heading: "Add a picker",
      path: "/tasks/choose-a-basemap/",
      anchor: "add-a-picker",
      url: `${SITE_ORIGIN}/tasks/choose-a-basemap/#add-a-picker`,
      snippet:
        "The picker lists every basemap you offer and shows its credits.",
    });
  });

  it("search_docs keeps to the limit", async () => {
    const found = JSON.parse(
      textOf(await callTool("search_docs", { query: "basemap", limit: 1 })),
    );

    expect(found.results).toHaveLength(1);
  });

  it.each([
    [{ query: "" }],
    [{ query: "x".repeat(201) }],
    [{ query: "basemap", limit: 0 }],
    [{ query: "basemap", limit: 21 }],
    [{ query: "basemap", limit: 1.5 }],
    [{}],
  ])("search_docs refuses %j", async (args) => {
    expect((await callTool("search_docs", args)).isError).toBe(true);
  });

  it("list_pages gives every page's title, path and description", async () => {
    const pages = JSON.parse(textOf(await callTool("list_pages", {})));

    expect(pages).toEqual([
      {
        title: "Choose a basemap",
        path: "/tasks/choose-a-basemap/",
        description: "Let people pick a basemap.",
      },
      {
        title: "Theming",
        path: "/guides/theming/",
        description: "Change the colours of the chrome.",
      },
    ]);
  });

  it("read_page gives the page's Markdown", async () => {
    const result = await callTool("read_page", { path: "/guides/theming/" });

    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toBe("# Theming\n\nChange the accent.\n");
  });

  it("read_page refuses a path that is not a page and does not repeat it back", async () => {
    const path = "/guides/../../secret";
    const result = await callTool("read_page", { path });

    expect(result.isError).toBe(true);
    expect(textOf(result)).not.toContain(path);
    expect(textOf(result)).toContain("list_pages");
  });

  it("read_page refuses an overlong path", async () => {
    expect(
      (await callTool("read_page", { path: `/${"a".repeat(300)}/` })).isError,
    ).toBe(true);
  });

  it("says so, without detail, when the build's index cannot be read", async () => {
    const reply = await replyOf(
      await handleMcpRequest(
        rpc("tools/call", { name: "list_pages", arguments: {} }),
        fakeAssets({}),
      ),
    );
    const result = reply.result as unknown as ToolResult;

    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe(UNAVAILABLE);
  });

  it("answers a fixed message, never an error's own text, when reading fails", async () => {
    const throwing = {
      async fetch(): Promise<Response> {
        throw new Error("secret detail from deep inside");
      },
    };

    const result = (
      await replyOf(
        await handleMcpRequest(
          rpc("tools/call", { name: "search_docs", arguments: { query: "x" } }),
          throwing,
        ),
      )
    ).result as unknown as ToolResult;

    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe(UNAVAILABLE);
  });
});

describe("the HTTP gate", () => {
  it.each(["GET", "DELETE", "PUT", "OPTIONS", "HEAD"])(
    "answers %s with 405 and Allow: POST",
    async (method) => {
      const response = await handleMcpRequest(
        new Request(ENDPOINT, { method }),
        fakeAssets(SAMPLE_FILES),
      );

      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe("POST");
    },
  );

  it("refuses a request from another origin, as a browser on another site would send it", async () => {
    const response = await handleMcpRequest(
      post(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }), {
        Origin: "https://attacker.example",
      }),
      fakeAssets(SAMPLE_FILES),
    );

    expect(response.status).toBe(403);
    expect((await replyOf(response)).error?.code).toBe(-32600);
  });

  it.each([
    "null",
    SITE_ORIGIN.replace("https:", "http:"),
    `${SITE_ORIGIN}.attacker.example`,
  ])("refuses the origin %s", async (origin) => {
    const response = await handleMcpRequest(
      post(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }), {
        Origin: origin,
      }),
      fakeAssets(SAMPLE_FILES),
    );

    expect(response.status).toBe(403);
  });

  it("accepts a request from the documentation site's own origin", async () => {
    const response = await handleMcpRequest(
      post(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }), {
        Origin: SITE_ORIGIN,
      }),
      fakeAssets(SAMPLE_FILES),
    );

    expect(response.status).toBe(200);
  });

  it("refuses a body over the limit before reading it", async () => {
    const response = await handleMcpRequest(
      post("x", { "Content-Length": String(MAX_REQUEST_BYTES + 1) }),
      fakeAssets(SAMPLE_FILES),
    );

    expect(response.status).toBe(413);
  });

  it("refuses a body that grows over the limit while it is read", async () => {
    const chunk = new TextEncoder().encode("x".repeat(1024));
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1;
        controller.enqueue(chunk);
      },
    });
    const request = new Request(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: stream,
      duplex: "half",
    } as RequestInit);
    expect(request.headers.get("Content-Length")).toBeNull();

    const response = await handleMcpRequest(request, fakeAssets(SAMPLE_FILES));

    expect(response.status).toBe(413);
    expect(sent).toBeLessThan(MAX_REQUEST_BYTES / chunk.length + 3);
  });

  it("refuses a body that is not sent as JSON", async () => {
    const response = await handleMcpRequest(
      post(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }), {
        "Content-Type": "text/plain",
      }),
      fakeAssets(SAMPLE_FILES),
    );

    expect(response.status).toBe(415);
  });

  it("answers a body that is not JSON with a JSON-RPC parse error", async () => {
    const response = await handleMcpRequest(
      post("{not json"),
      fakeAssets(SAMPLE_FILES),
    );

    expect(response.status).toBe(400);
    expect(await replyOf(response)).toEqual({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: "Parse error" },
    });
  });

  it("refuses subscriptions/listen: the documentation does not change while a deploy is live", async () => {
    const reply = await replyOf(
      await handleMcpRequest(
        rpc("subscriptions/listen", {}, 7),
        fakeAssets(SAMPLE_FILES),
      ),
    );

    expect(reply).toEqual({
      jsonrpc: "2.0",
      id: 7,
      error: { code: -32601, message: "Method not found" },
    });
  });

  it.each([
    [
      "a batch of calls",
      [
        { jsonrpc: "2.0", id: 1, method: "ping" },
        { jsonrpc: "2.0", id: 2, method: "tools/list" },
      ],
    ],
    [
      "a batch holding a refused method",
      [
        { jsonrpc: "2.0", id: 1, method: "ping" },
        { jsonrpc: "2.0", id: 2, method: "subscriptions/listen" },
      ],
    ],
    ["an empty batch", []],
  ])(
    "refuses %s: one request for each body bounds the work a body can ask for",
    async (_name, batch) => {
      const assets = fakeAssets(SAMPLE_FILES);
      const response = await handleMcpRequest(
        post(JSON.stringify(batch)),
        assets,
      );

      expect(response.status).toBe(400);
      expect(await replyOf(response)).toEqual({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Batch requests are not supported" },
      });
      expect(assets.requested).toEqual([]);
    },
  );

  it("answers a body that cannot be read with a JSON-RPC error and the safety headers", async () => {
    const broken = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error("connection lost"));
      },
    });
    const request = new Request(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: broken,
      duplex: "half",
    } as RequestInit);

    const response = await handleMcpRequest(request, fakeAssets(SAMPLE_FILES));

    expect(response.status).toBe(500);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await replyOf(response)).toEqual({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32603, message: "Internal error" },
    });
  });

  it("gives every answer the safety headers and no cookie", async () => {
    const requests = [
      rpc("ping"),
      new Request(ENDPOINT, { method: "GET" }),
      post("{", { Origin: "https://attacker.example" }),
      post("{not json"),
      post("x", { "Content-Length": String(MAX_REQUEST_BYTES + 1) }),
    ];
    for (const request of requests) {
      const response = await handleMcpRequest(
        request,
        fakeAssets(SAMPLE_FILES),
      );

      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(response.headers.get("Content-Security-Policy")).toBe(
        "default-src 'none'; frame-ancestors 'none'",
      );
      expect(response.headers.get("Set-Cookie")).toBeNull();
      expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
    }
  });
});

describe("privacy", () => {
  it("writes nothing to the console, whatever is asked", async () => {
    const methods = ["log", "info", "warn", "error", "debug"] as const;
    const spies = methods.map((name) =>
      vi.spyOn(console, name).mockImplementation(() => undefined),
    );
    const secret = "a query only the asker knows";
    const requests = [
      rpc("initialize", INITIALIZE),
      rpc("tools/call", { name: "search_docs", arguments: { query: secret } }),
      rpc("tools/call", { name: "read_page", arguments: { path: secret } }),
      rpc("tools/call", { name: "search_docs", arguments: { query: 5 } }),
      rpc(secret),
      post(`{${secret}`),
      post(secret, { Origin: "https://attacker.example" }),
    ];

    for (const request of requests) {
      await (await handleMcpRequest(request, fakeAssets(SAMPLE_FILES))).text();
    }
    await (
      await handleMcpRequest(
        rpc("tools/call", { name: "list_pages", arguments: {} }),
        fakeAssets({}),
      )
    ).text();

    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});
