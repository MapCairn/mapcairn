// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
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

  it("caps the CPU time of each request, so no request can run for the platform's whole allowance", () => {
    const { worker: config } = cloudflareConfig as {
      worker: { limits?: { cpuMs?: number } };
    };

    expect(config.limits?.cpuMs).toBe(1_000);
  });

  it("traces one request in ten, keeping fewer records of who asked", () => {
    const { worker: config } = cloudflareConfig as {
      worker: { observability: { traces: { headSamplingRate: number } } };
    };

    expect(config.observability.traces.headSamplingRate).toBe(0.1);
  });
});
