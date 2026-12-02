// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

function read(file: string): string {
  return readFileSync(path.join(REPO, file), "utf8");
}

const SDK_WORKFLOW = ".github/workflows/sdk-packages.yml";

/** The text of the `sdk-packages` job: from its key to the end of the file. */
function sdkPackagesJob(): string {
  const workflow = read(SDK_WORKFLOW);
  const start = workflow.indexOf("\n  sdk-packages:\n");
  expect(start).toBeGreaterThan(-1);
  return workflow.slice(start);
}

/** The lines of a workflow with comments removed, so checks see what runs. */
function withoutComments(text: string): string {
  return text
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .join("\n");
}

describe("the SDK packages job in sdk-packages.yml", () => {
  const job = withoutComments(sdkPackagesJob());

  it("is called SDK packages and runs the pack check and the consumer check", () => {
    expect(job).toContain("name: SDK packages");
    expect(job).toContain("run: npm run pack:check");
    expect(job).toContain("run: npm run consumer:check");
  });

  it("installs the repository's own Chromium and WebKit before the consumer check, which fails without them", () => {
    const install = job.indexOf(
      "npx --no-install playwright install --with-deps chromium webkit",
    );
    expect(install).toBeGreaterThan(-1);
    expect(install).toBeLessThan(job.indexOf("run: npm run consumer:check"));
    expect(job.indexOf("run: npm ci --ignore-scripts")).toBeLessThan(install);
  });

  /*
   * Issue 1240: the browser download took 34 seconds to 3 minutes on normal
   * runs and 8 to 10 minutes when it stalled, and a stall used up the job's
   * limit and cancelled it. A stalled attempt must be cut short and tried again
   * inside the job's limit.
   */
  describe("the browser install", () => {
    const step = job.slice(
      job.indexOf("- name: Install Chromium and WebKit"),
      job.indexOf("- name: Install the tarballs"),
    );
    const attempts = Number(/ATTEMPTS: (\d+)/.exec(step)?.[1]);
    const attemptSeconds = Number(/ATTEMPT_SECONDS: (\d+)/.exec(step)?.[1]);
    const jobMinutes = Number(/timeout-minutes: (\d+)/.exec(job)?.[1]);

    it("cuts each attempt short with a limit, and kills what ignores it", () => {
      expect(step).toMatch(
        /timeout --kill-after=\d+ "\$ATTEMPT_SECONDS" npx --no-install playwright install --with-deps chromium webkit/,
      );
    });

    it("tries again, and fails the step when every attempt fails", () => {
      expect(attempts).toBeGreaterThan(1);
      expect(step).toContain('for attempt in $(seq "$ATTEMPTS")');
      expect(step).toContain("exit 0");
      expect(step.trimEnd().endsWith("exit 1")).toBe(true);
    });

    it("keeps every attempt, a slow download and the other steps inside the job's limit", () => {
      const normalMinutesOutsideTheInstall = 10;
      const worstInstallMinutes = (attempts * attemptSeconds) / 60;
      expect(attemptSeconds).toBeGreaterThan(180);
      expect(jobMinutes).toBeGreaterThan(
        worstInstallMinutes + normalMinutesOutsideTheInstall,
      );
    });
  });

  it("is the only job in its workflow, so the text above is all of it", () => {
    const workflow = withoutComments(read(SDK_WORKFLOW));
    const jobs = workflow.slice(workflow.indexOf("\njobs:\n"));
    expect(jobs.match(/^ {2}[\w-]+:$/gm)).toEqual(["  sdk-packages:"]);
  });

  it("reads the repository and nothing else, and does not keep the token", () => {
    expect(job).toMatch(/permissions:\n\s+contents: read/);
    expect(job).toContain("persist-credentials: false");
    expect(job).not.toMatch(/(?:write|id-token)/);
  });

  it("pins every action to a commit", () => {
    const uses = [...job.matchAll(/uses:\s*(\S+)/g)].map((match) => match[1]);
    expect(uses.length).toBeGreaterThan(0);
    for (const action of uses) {
      expect(action).toMatch(/@[0-9a-f]{40}$/);
    }
  });

  it("passes the base branch through the environment, never into a command", () => {
    expect(job).toContain("BASE_REF: ${{ github.base_ref }}");
    const commands = job
      .split("\n")
      .filter((line) => /^\s+(?:run: |elif |echo |git )/.test(line));
    expect(commands.length).toBeGreaterThan(0);
    for (const line of commands) {
      expect(line).not.toContain("${{");
    }
  });

  it("runs for each pushed head and not for a title or description edit", () => {
    expect(withoutComments(read(SDK_WORKFLOW))).toContain(
      "\non:\n  pull_request:\n    types: [opened, synchronize, reopened]\n  push:\n    branches: [main]\n",
    );
  });

  it("cancels only an older run of its own for the same ref", () => {
    expect(withoutComments(read(SDK_WORKFLOW))).toContain(
      "concurrency:\n  group: sdk-packages-${{ github.workflow }}-${{ github.ref }}\n  cancel-in-progress: true",
    );
  });

  describe("the step that decides whether to run", () => {
    const script = job.slice(job.indexOf("changed="));
    const filter = new RegExp(
      /grep -Eq '(.+?)' <<</.exec(job)?.[1] ?? "no filter found",
    );

    /* A retarget to main runs nothing, so a pass made against another base stays. */
    it("always runs on a push, and on a pull request into any base but main, before it reads the diff", () => {
      const early =
        /if \[ "\$EVENT_NAME" != "pull_request" \] \|\| \[ "\$BASE_REF" != "main" \]; then\n\s+echo "run=true" >> "\$GITHUB_OUTPUT"\n\s+exit 0\n\s+fi\n/.exec(
          job,
        );
      expect(early).not.toBeNull();
      expect(early?.index).toBeLessThan(job.indexOf("changed="));
      expect(early?.index).toBeLessThan(job.indexOf('echo "run=false"'));
    });

    it("reads the diff on its own line and greps a here-string, so a failing git or a closed pipe cannot pass it", () => {
      expect(job).toContain(
        'changed="$(git diff --name-only "origin/$BASE_REF...HEAD")"',
      );
      expect(script).toContain('<<<"$changed"');
      expect(job).not.toMatch(/git diff[^\n]*\|/);
      expect(job).not.toMatch(/\|\s*grep/);
    });

    it.each([
      "packages/core/src/index.ts",
      "packages/map/package.json",
      "packages/sdk/README.md",
      "packages/theme/src/tokens.css.ts",
      "scripts/release/packCheck.mjs",
      "scripts/buildPackage.mjs",
      "scripts/buildSdk.mjs",
      "scripts/entryPoint.mjs",
      "package.json",
      "package-lock.json",
      "tsconfig.base.json",
      ".npmrc",
      ".github/workflows/sdk-packages.yml",
    ])("runs for a change to %s", (file) => {
      expect(filter.test(file)).toBe(true);
    });

    it.each([
      "packages/web/src/App.tsx",
      "packages/web/package.json",
      "examples/embed/src/main.tsx",
      "sites/docs/docs/guides/public-api.md",
      "scripts/names-check.mjs",
      ".github/workflows/ci.yml",
      ".github/workflows/cla.yml",
      "README.md",
    ])("does not run for a change to %s", (file) => {
      expect(filter.test(file)).toBe(false);
    });
  });

  it("checks out the whole history, which the diff against the base needs", () => {
    expect(job).toContain("fetch-depth: 0");
  });
});

describe("the repeatable build comparison", () => {
  const workflow = withoutComments(
    read(".github/workflows/repeatable-build.yml"),
  );

  it("removes every dist folder before the second build, or it compares a build with itself", () => {
    const rebuild = workflow.slice(workflow.indexOf("Second build from clean"));
    expect(rebuild.slice(0, rebuild.indexOf("Hash the second"))).toContain(
      'rm -rf "packages/${package}/dist"',
    );
  });

  it.each(["first", "second"])(
    "hashes the dist folders and the packed tarballs of the %s build",
    (which) => {
      const start = workflow.indexOf(`Hash the ${which} build`);
      const step = workflow.slice(start, start + 1200);
      expect(step).toContain("packages/${package}/dist");
      expect(step).toContain("npm pack --ignore-scripts");
      expect(step).toContain(`${which}-tarballs`);
    },
  );
});

describe("the throwaway consumer", () => {
  const folder = path.join(REPO, "scripts/release/consumer");
  const files = readdirSync(folder, { recursive: true }).map(String);

  it("holds no file a test runner would pick up", () => {
    expect(files.filter((file) => /\.(test|spec)\./.test(file))).toEqual([]);
  });

  it("builds with no style plugin, as an outside app would", () => {
    for (const file of files.filter((name) =>
      /\.(tsx?|mjs|json)$/.test(name),
    )) {
      expect(readFileSync(path.join(folder, file), "utf8"), file).not.toMatch(
        /vanilla-extract|@mapcairn\/source/,
      );
    }
  });

  it("is not a workspace, so a root install never links it", () => {
    const root = JSON.parse(read("package.json")) as {
      workspaces: string[];
    };
    expect(root.workspaces.some((pattern) => pattern.includes("scripts"))).toBe(
      false,
    );
  });
});
