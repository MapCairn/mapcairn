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

  it("is reached only for the endpoint's path: every other request is served from the files first", () => {
    const { worker: config } = cloudflareConfig as {
      worker: { assets: { runWorkerFirst: unknown }; entrypoint: string };
    };

    expect(config.assets.runWorkerFirst).toEqual([MCP_PATH]);
    expect(config.entrypoint).toBe("./workers/app.ts");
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

  it("keeps the logs and traces of one request in ten, keeping fewer records of who asked", () => {
    const { worker: config } = cloudflareConfig as {
      worker: {
        observability: {
          headSamplingRate: number;
          logs: { headSamplingRate: number };
          traces: { headSamplingRate: number };
        };
      };
    };
    const { observability } = config;

    expect(observability.headSamplingRate).toBe(0.1);
    expect(observability.logs.headSamplingRate).toBe(0.1);
    expect(observability.traces.headSamplingRate).toBe(0.1);
  });
});
