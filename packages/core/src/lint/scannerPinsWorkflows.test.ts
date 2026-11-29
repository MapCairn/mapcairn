// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** A workflow's lines with comments removed, so checks see only what runs. */
function code(file: string): string {
  return readFileSync(path.join(REPO, ".github/workflows", file), "utf8")
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .join("\n");
}

/** Every `run: |` script body in a workflow, with its surrounding YAML keys excluded. */
function runScripts(source: string): string[] {
  const lines = source.split("\n");
  const scripts: string[] = [];
  for (let index = 0; index < lines.length; index++) {
    const key = lines[index].match(/^(\s+)run: \|$/);
    if (key) {
      const indent = key[1].length;
      const body: string[] = [];
      for (index++; index < lines.length; index++) {
        const line = lines[index];
        if (line.trim() === "" || line.startsWith(" ".repeat(indent + 1))) {
          body.push(line);
        } else {
          break;
        }
      }
      scripts.push(body.join("\n"));
    }
  }
  return scripts;
}
describe(".github/workflows/zizmor.yml", () => {
  const source = code("zizmor.yml");
  const dockerfile = readFileSync(
    path.join(REPO, ".github/zizmor/Dockerfile"),
    "utf8",
  );
  const from = dockerfile.split("\n").filter((line) => /^\s*FROM\s/.test(line));

  it("pins zizmor once, by exact tag and digest, in a Dockerfile, never latest", () => {
    expect(from).toHaveLength(1);
    expect(from[0]).toMatch(
      /^FROM ghcr\.io\/zizmorcore\/zizmor:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/,
    );
  });

  it("is the only place the workflow gets zizmor from", () => {
    expect(source).not.toMatch(/zizmorcore\/zizmor-action/);
    expect(source).not.toMatch(/^\s+version:/m);
    expect(source).toContain(".github/zizmor/Dockerfile");
  });

  it("is kept current by Dependabot's docker ecosystem", () => {
    const dependabot = readFileSync(
      path.join(REPO, ".github/dependabot.yml"),
      "utf8",
    );
    expect(dependabot).toMatch(
      /package-ecosystem:\s*"docker"\s+directory:\s*"\/\.github\/zizmor"/,
    );
  });

  it("keeps the two check names and the SARIF upload for code scanning", () => {
    expect(source).toContain("zizmor (pull request)");
    expect(source).toContain("zizmor (code scanning)");
    expect(source).toMatch(/codeql-action\/upload-sarif@\S+/);
    expect(source).toContain("category: zizmor");
  });

  it("passes the GitHub token through the environment, not into the script", () => {
    expect([
      ...source.matchAll(/GH_TOKEN:\s*\$\{\{\s*github\.token/g),
    ]).toHaveLength(2);
    expect(runScripts(source)).toHaveLength(2);
    for (const script of runScripts(source)) {
      expect(script).not.toContain("${{");
    }
  });
});

describe("the TruffleHog scanner pin", () => {
  const source = code("secret-scan.yml");
  const dockerfile = readFileSync(
    path.join(REPO, ".github/trufflehog/Dockerfile"),
    "utf8",
  );
  const from = dockerfile.split("\n").filter((line) => /^\s*FROM\s/.test(line));

  it("is one image line in a Dockerfile, by exact tag and digest, never latest", () => {
    expect(from).toHaveLength(1);
    expect(from[0]).toMatch(
      /^FROM ghcr\.io\/trufflesecurity\/trufflehog:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/,
    );
  });

  it("is the only place the workflow gets the scanner from", () => {
    expect(source).not.toMatch(/trufflesecurity\/trufflehog/);
    expect(source).not.toMatch(/^\s+version:/m);
    expect(source).toContain(".github/trufflehog/Dockerfile");
  });

  it("is kept current by Dependabot's docker ecosystem", () => {
    const dependabot = readFileSync(
      path.join(REPO, ".github/dependabot.yml"),
      "utf8",
    );
    expect(dependabot).toMatch(
      /package-ecosystem:\s*"docker"\s+directory:\s*"\/\.github\/trufflehog"/,
    );
  });

  it("passes the pull request's commits through the environment, not into the script", () => {
    const run = source.slice(source.indexOf("docker run"));
    expect(run).not.toContain("${{");
    expect(source).toMatch(
      /BASE:\s*\$\{\{\s*github\.event\.pull_request\.base\.sha/,
    );
    expect(source).toMatch(
      /HEAD:\s*\$\{\{\s*github\.event\.pull_request\.head\.sha/,
    );
  });

  it("still reports verified results only", () => {
    expect(source).toContain("--results=verified");
  });
});
