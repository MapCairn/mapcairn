// SPDX-License-Identifier: Apache-2.0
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

/** The lines of one top-level job, from its key to the next job or the end. */
function job(source: string, name: string): string {
  const lines = source.split("\n");
  const start = lines.indexOf(`  ${name}:`);
  expect(start, `job ${name} exists`).toBeGreaterThanOrEqual(0);
  const next = lines.findIndex(
    (line, index) => index > start && /^ {0,2}\S/.test(line),
  );
  return lines.slice(start, next === -1 ? undefined : next).join("\n");
}

/** The `updates:` entries of dependabot.yml, one string each. */
function dependabotEntries(): string[] {
  return readFileSync(path.join(REPO, ".github/dependabot.yml"), "utf8")
    .split(/^ {2}- (?=package-ecosystem:)/m)
    .slice(1);
}

describe(".github/dependabot.yml", () => {
  it("names no docker directory under .github, where GitHub refuses the update's pull request", () => {
    const docker = dependabotEntries().filter((entry) =>
      entry.startsWith('package-ecosystem: "docker"'),
    );
    expect(docker).toHaveLength(2);
    for (const entry of docker) {
      expect(entry).not.toMatch(/director(y|ies):[^\n]*\.github/);
    }
  });
});

describe(".github/workflows/zizmor.yml", () => {
  const source = code("zizmor.yml");
  const dockerfile = readFileSync(
    path.join(REPO, "scripts/scanners/zizmor/Dockerfile"),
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
    expect(source).toContain("scripts/scanners/zizmor/Dockerfile");
  });

  it("is kept current by one Dependabot docker entry", () => {
    const entries = dependabotEntries().filter((entry) =>
      entry.includes('directory: "/scripts/scanners/zizmor"'),
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatch(/^package-ecosystem: "docker"/);
  });

  it("runs on a pull request that changes the pinned image", () => {
    const paths = source.match(/pull_request:\n\s+paths:\n((?:\s+- .*\n)+)/);
    expect(paths?.[1]).toContain('- "scripts/scanners/zizmor/Dockerfile"');
  });

  it("runs the pinned image in both jobs, with the persona and collection settings", () => {
    for (const name of ["check", "report"]) {
      const scripts = runScripts(job(source, name));
      expect(scripts, `${name} has one script`).toHaveLength(1);
      expect(scripts[0]).toContain("scripts/scanners/zizmor/Dockerfile");
      expect(scripts[0]).toContain('"$image"');
      expect(scripts[0]).toContain("--persona=regular");
      expect(scripts[0]).toContain("--collect=default");
    }
  });

  it("prints annotations on a pull request and writes the SARIF file that is uploaded", () => {
    const [check] = runScripts(job(source, "check"));
    expect(check).toContain("--format=github");
    expect(check).not.toContain("--format=sarif");

    const report = job(source, "report");
    const [script] = runScripts(report);
    const uploaded = report.match(/sarif_file:\s*(\S+)/)?.[1];
    expect(uploaded).toBeTruthy();
    expect(script).toContain("--format=sarif");
    expect(script).toContain(`> ${uploaded}`);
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
    path.join(REPO, "scripts/scanners/trufflehog/Dockerfile"),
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
    expect(source).toContain("scripts/scanners/trufflehog/Dockerfile");
  });

  it("is kept current by Dependabot's docker ecosystem", () => {
    const dependabot = readFileSync(
      path.join(REPO, ".github/dependabot.yml"),
      "utf8",
    );
    expect(dependabot).toMatch(
      /package-ecosystem:\s*"docker"\s+directory:\s*"\/scripts\/scanners\/trufflehog"/,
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
