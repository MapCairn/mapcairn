// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { SAMPLE_FILES } from "../workers/fakeAssets";
import { UNAVAILABLE } from "../workers/mcpServer";
import { buildFolderAssets, mcpSmokeFindings } from "./mcpSmoke";

let build = "";

afterEach(() => {
  rmSync(build, { recursive: true, force: true });
});

function writeBuild(files: Readonly<Record<string, string>>): string {
  build = mkdtempSync(join(tmpdir(), "mcp-smoke-"));
  for (const [path, body] of Object.entries(files)) {
    const file = join(build, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
  return build;
}

describe("mcpSmokeFindings", () => {
  it("finds nothing wrong when the handler lists three tools and a search finds a section", async () => {
    expect(await mcpSmokeFindings(writeBuild(SAMPLE_FILES), "accent")).toEqual(
      [],
    );
  });

  it("reports a search that finds nothing", async () => {
    expect(
      await mcpSmokeFindings(writeBuild(SAMPLE_FILES), "zzzz-no-such-word"),
    ).toEqual(['search_docs found nothing for "zzzz-no-such-word".']);
  });

  it("reports a build with no index", async () => {
    expect(await mcpSmokeFindings(writeBuild({}), "accent")).toEqual([
      `search_docs failed: ${UNAVAILABLE}`,
    ]);
  });
});

describe("buildFolderAssets", () => {
  it("answers a file of the build folder and 404 for one outside it", async () => {
    const assets = buildFolderAssets(writeBuild({ "/a.txt": "inside" }));
    writeFileSync(join(dirname(build), "outside.txt"), "outside");

    const inside = await assets.fetch(new Request("http://x.test/a.txt"));
    const outside = await assets.fetch(
      new Request("http://x.test/%2e%2e/outside.txt"),
    );

    expect(await inside.text()).toBe("inside");
    expect(outside.status).toBe(404);
    rmSync(join(dirname(build), "outside.txt"));
  });
});
