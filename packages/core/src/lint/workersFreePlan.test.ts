// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** The three Workers' configuration files, which the Workers Free plan has to accept. */
const WORKER_CONFIGS = [
  "packages/web/cloudflare.config.ts",
  "sites/docs/cloudflare.config.ts",
  "sites/storybook/cloudflare.config.ts",
];

/**
 * Settings the Workers Free plan does not offer or that only matter on a paid
 * plan: a CPU limit (`limits`, `cpuMs`, `cpu_ms`) and the usage model.
 */
const PAID_ONLY_SETTING = /\b(limits|cpu_?ms|usage_?model)\s*:/i;

/**
 * The preview deploy of a Worker, which is off: the command and the scripts
 * that run it. A setting that leaves it on is {@link PREVIEWS_ON}.
 */
const PREVIEW_DEPLOY = /cf previews|deploy:preview/i;

/** A Worker setting that turns preview URLs on. */
const PREVIEWS_ON = /preview_?urls\s*:\s*true/i;

/**
 * A Worker setting that turns preview URLs off. Leaving it out would not turn
 * off a setting a deployed Worker already has: `cf` then changes nothing.
 */
const PREVIEWS_OFF = /previewUrls:\s*false/;

/** Every tracked file that can carry a setting, a script or a sentence about a deploy. */
function trackedFiles(): string[] {
  return execFileSync("git", ["ls-files", "-z"], {
    cwd: REPO,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
    .split("\0")
    .filter((file) =>
      /\.(md|mdx|yml|yaml|json|mjs|cjs|ts|tsx|toml)$/.test(file),
    )
    .filter((file) => !file.endsWith("CHANGELOG.md"))
    .filter((file) => !file.endsWith("workersFreePlan.test.ts"));
}

describe("the Workers Free plan", () => {
  it.each(WORKER_CONFIGS)("%s sets nothing only a paid plan offers", (file) => {
    const source = readFileSync(path.join(REPO, file), "utf8");
    expect(source.match(PAID_ONLY_SETTING)?.[0]).toBeUndefined();
  });

  it.each(WORKER_CONFIGS)("%s turns preview URLs off", (file) => {
    const source = readFileSync(path.join(REPO, file), "utf8");
    expect(source.match(PREVIEWS_ON)?.[0]).toBeUndefined();
    expect(source.match(PREVIEWS_OFF)).not.toBeNull();
  });

  it("is not told, by a setting, a script or a guide, to deploy a preview", () => {
    const mentions = trackedFiles().filter((file) =>
      PREVIEW_DEPLOY.test(readFileSync(path.join(REPO, file), "utf8")),
    );
    expect(mentions).toEqual([]);
  });
});
