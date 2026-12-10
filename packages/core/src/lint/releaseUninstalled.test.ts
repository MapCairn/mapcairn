// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** The most a Node process that only imports one script may take. */
const IMPORT_TIMEOUT_MS = 30_000;

/** The release workflow runs these in jobs whose checkout has nothing installed. */
const RUN_UNINSTALLED = [
  "tarballs.mjs",
  "verifyRelease.mjs",
  "consumerCheck.mjs",
];

let checkout = "";

beforeAll(() => {
  checkout = mkdtempSync(path.join(os.tmpdir(), "mapcairn-uninstalled-"));
  cpSync(path.join(REPO, "scripts"), path.join(checkout, "scripts"), {
    recursive: true,
  });
  copyFileSync(
    path.join(REPO, "pnpm-lock.yaml"),
    path.join(checkout, "pnpm-lock.yaml"),
  );
});

afterAll(() => {
  rmSync(checkout, { recursive: true, force: true });
});

describe("a release script in a checkout with nothing installed", () => {
  it.each(RUN_UNINSTALLED)(
    "%s loads without a third-party package",
    (script) => {
      const url = pathToFileURL(
        path.join(checkout, "scripts/release", script),
      ).href;
      const result = spawnSync(
        process.execPath,
        ["--input-type=module", "-e", `await import(${JSON.stringify(url)});`],
        { cwd: checkout, encoding: "utf8", timeout: IMPORT_TIMEOUT_MS },
      );

      expect(result.stderr).not.toContain("ERR_MODULE_NOT_FOUND");
      expect(result.status).toBe(0);
    },
    IMPORT_TIMEOUT_MS,
  );
});

describe("the consumer check in a checkout with nothing installed", () => {
  it("reads the locked tool versions without the yaml package", () => {
    const url = pathToFileURL(
      path.join(checkout, "scripts/release/consumerCheck.mjs"),
    ).href;
    const result = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `const check = await import(${JSON.stringify(url)});
console.log(JSON.stringify(check.lockedToolVersions(${JSON.stringify(checkout)})));`,
      ],
      { cwd: checkout, encoding: "utf8", timeout: IMPORT_TIMEOUT_MS },
    );

    expect(result.stderr).not.toContain("Cannot find module");
    expect(result.status).toBe(0);
    expect(Object.keys(JSON.parse(result.stdout))).toEqual(
      expect.arrayContaining(["react", "vite", "webpack", "maplibre-gl"]),
    );
  });
});

describe("the pack check in the release workflow's check job", () => {
  const workflow = readFileSync(
    path.join(REPO, ".github/workflows/release.yml"),
    "utf8",
  );
  const job = workflow.slice(
    workflow.indexOf("\n  check:\n"),
    workflow.indexOf("\n  github-release:\n"),
  );

  it("installs into a copy of the checkout, so the consumer check's checkout stays uninstalled", () => {
    const step = job
      .split("\n      - ")
      .find((text) => text.startsWith("name: Check what each tarball holds"));
    expect(step).toContain("run: |");
    const order = [
      'cp -R . "$RUNNER_TEMP/pack-check"',
      'cd "$RUNNER_TEMP/pack-check"',
      "pnpm install --frozen-lockfile --ignore-scripts",
      'packCheck.mjs --tarballs "$GITHUB_WORKSPACE/release"',
    ].map((text) => step?.indexOf(text) ?? -1);

    expect(order.every((index) => index > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(job.indexOf("tarballs.mjs check release")).toBeLessThan(
      job.indexOf("pnpm install --frozen-lockfile"),
    );
    expect(job.indexOf("packCheck.mjs")).toBeLessThan(
      job.indexOf("consumerCheck.mjs --tarballs release"),
    );
  });
});
