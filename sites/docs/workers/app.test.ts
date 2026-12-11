// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import cloudflareConfig from "../cloudflare.config";
import { SITE_ORIGIN } from "../src/siteConfig";
import worker, { MCP_PATH } from "./app";
import { fakeAssets, SAMPLE_FILES } from "./fakeAssets";

describe("the documentation Worker", () => {
  it("answers the MCP endpoint itself", async () => {
    const assets = fakeAssets(SAMPLE_FILES);

    const response = await worker.fetch(
      new Request(`${SITE_ORIGIN}${MCP_PATH}`),
      { ASSETS: assets },
    );

    expect(response.status).toBe(405);
    expect(assets.requested).toEqual([]);
  });

  it("hands every other address to the static files", async () => {
    const assets = fakeAssets(SAMPLE_FILES);

    const response = await worker.fetch(
      new Request(`${SITE_ORIGIN}/guides/theming.md`),
      { ASSETS: assets },
    );

    expect(await response.text()).toBe("# Theming\n\nChange the accent.\n");
    expect(assets.requested).toEqual(["/guides/theming.md"]);
  });

  it("answers a page's address with its Markdown copy when the request asks for Markdown", async () => {
    const assets = fakeAssets(SAMPLE_FILES);

    const response = await worker.fetch(
      new Request(`${SITE_ORIGIN}/guides/theming/`, {
        headers: { Accept: "text/markdown" },
      }),
      { ASSETS: assets },
    );

    expect(await response.text()).toBe("# Theming\n\nChange the accent.\n");
    expect(response.headers.get("Vary")).toBe("Accept");
    expect(response.headers.get("Content-Security-Policy")).toContain(
      "default-src 'self'",
    );
  });

  it("is reached for the endpoint and for page addresses only: files, the build's assets and /health are served first", () => {
    const { worker: config } = cloudflareConfig as {
      worker: { assets: { runWorkerFirst: unknown }; entrypoint: string };
    };

    expect(config.assets.runWorkerFirst).toEqual([
      "/*",
      "!/assets/*",
      "!/health",
      "!/*.md",
      "!/*.txt",
      "!/*.json",
      "!/*.xml",
      "!/*.svg",
      "!/*.html",
    ]);
    expect(config.entrypoint).toBe("./workers/app.ts");
  });

  it("leaves nothing out that matches the MCP endpoint's path", () => {
    const { worker: config } = cloudflareConfig as {
      worker: { assets: { runWorkerFirst: string[] } };
    };
    const leftOut = config.assets.runWorkerFirst
      .filter((pattern) => pattern.startsWith("!"))
      .map(
        (pattern) => new RegExp(`^${pattern.slice(1).replace(/\*/g, ".*")}$`),
      );

    expect(leftOut.some((pattern) => pattern.test(MCP_PATH))).toBe(false);
  });

  it("reads and prepares the index once for the Worker instance, even when each request brings its own bindings", async () => {
    vi.resetModules();
    const { default: fresh } = await import("./app");
    const first = fakeAssets(SAMPLE_FILES);
    const second = fakeAssets(SAMPLE_FILES);
    const search = (): Request =>
      new Request(`${SITE_ORIGIN}${MCP_PATH}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "MCP-Protocol-Version": "2025-11-25",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "search_docs", arguments: { query: "accent" } },
        }),
      });

    await (await fresh.fetch(search(), { ASSETS: first })).text();
    await (await fresh.fetch(search(), { ASSETS: second })).text();

    expect(first.requested).toEqual(["/mcp-index.json"]);
    expect(second.requested).toEqual([]);
  });

  it("sets no CPU limit, which the Workers Free plan does not offer", () => {
    const { worker: config } = cloudflareConfig as {
      worker: { limits?: unknown };
    };

    expect(config.limits).toBeUndefined();
  });

  it("traces one request in ten, keeping fewer records of who asked", () => {
    const { worker: config } = cloudflareConfig as {
      worker: { observability: { traces: { headSamplingRate: number } } };
    };

    expect(config.observability.traces.headSamplingRate).toBe(0.1);
  });
});
