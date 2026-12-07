// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  BUILD_SCRIPTS,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/buildInputs.mjs";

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
    expect(job).toContain("run: pnpm run pack:check");
    expect(job).toContain("run: pnpm run consumer:check");
  });

  it("packs the tarballs as a release does and checks them, so a tarball that keeps the source condition fails before a release", () => {
    const step = stepNamed("Check the tarballs as a release packs them");
    expect(step).toContain("if: steps.changed.outputs.run == 'true'");
    expect(step).toContain(
      'node scripts/release/tarballs.mjs pack "$RUNNER_TEMP/tarballs"',
    );
    expect(step).toContain(
      'node scripts/release/packCheck.mjs --tarballs "$RUNNER_TEMP/tarballs"',
    );
    expect(job.indexOf("run: pnpm run pack:check")).toBeLessThan(
      job.indexOf("Check the tarballs as a release packs them"),
    );
  });

  /** The text of one step, from its name to the next step's `- name:` or `- if:`. */
  function stepNamed(name: string): string {
    const start = job.indexOf(`- name: ${name}`);
    expect(start).toBeGreaterThan(-1);
    const rest = job.slice(start + 1);
    const end = rest.search(/\n {6}- (?:name|if|uses):/);
    return end === -1 ? rest : rest.slice(0, end);
  }

  /*
   * Issue 1240. The browsers need two installs that fail in different ways:
   * the system libraries (apt, as root, through sudo) and the browser archives
   * (a download as the runner user). The slow, stall-prone part is apt: runs
   * were cancelled and cut short while `apt-get` waited on the mirror, and
   * `timeout` cannot signal an apt-get that sudo started as root, so it kept
   * the dpkg lock and every later attempt failed at once (run 46991541560).
   */
  describe("the browser install", () => {
    const depsName = "Install the system libraries for Chromium and WebKit";
    const downloadName = "Download Chromium and WebKit";
    const deps = stepNamed(depsName);
    const download = stepNamed(downloadName);
    const attempts = Number(/ATTEMPTS: (\d+)/.exec(download)?.[1]);
    const attemptSeconds = Number(/ATTEMPT_SECONDS: (\d+)/.exec(download)?.[1]);
    const jobMinutes = Number(/timeout-minutes: (\d+)/.exec(job)?.[1]);

    it("installs the system libraries, then the browsers, after the dependencies and before the consumer check, which fails without them", () => {
      const depsAt = job.indexOf(`- name: ${depsName}`);
      const downloadAt = job.indexOf(`- name: ${downloadName}`);
      expect(deps).toContain(
        "run: pnpm exec playwright install-deps chromium webkit",
      );
      expect(download).toContain(
        "pnpm exec playwright install chromium webkit",
      );
      expect(
        job.indexOf("run: pnpm install --frozen-lockfile --ignore-scripts"),
      ).toBeLessThan(depsAt);
      expect(depsAt).toBeLessThan(downloadAt);
      expect(downloadAt).toBeLessThan(
        job.indexOf("run: pnpm run consumer:check"),
      );
    });

    it("never cuts short or runs again a command that uses apt, which keeps the dpkg lock", () => {
      expect(deps).not.toMatch(/timeout|for attempt|seq |while |until /);
      expect(deps).not.toContain("--with-deps");
    });

    it("keeps apt out of the part that is cut short and tried again", () => {
      expect(download).not.toMatch(/--with-deps|install-deps|sudo|apt/);
    });

    it("cuts each download attempt short with a limit, and kills what ignores it", () => {
      expect(download).toMatch(
        /timeout --kill-after=\d+ "\$ATTEMPT_SECONDS" pnpm exec playwright install chromium webkit/,
      );
    });

    it("tries again only when the earlier attempt is over, and fails the step when every attempt fails", () => {
      expect(attempts).toBeGreaterThan(1);
      expect(download).toContain('for attempt in $(seq "$ATTEMPTS")');
      expect(download).toContain("exit 0");
      expect(download.trimEnd().endsWith("exit 1")).toBe(true);
      expect(download).not.toMatch(/ & |&$|nohup|setsid|disown/m);
    });

    it("keeps a slow apt run, every download attempt and the other steps inside the job's limit", () => {
      // Measured on runs of this job: the download took 8 to 12 seconds, apt 20
      // to 60 seconds normally and about 15 minutes at the slowest mirror rate
      // seen (170 KB/s for 152 MB); the other steps take about 4.6 minutes.
      const slowestNormalDownloadSeconds = 15;
      const slowAptMinutes = 15;
      const normalMinutesOutsideTheInstall = 5;
      const worstDownloadMinutes = (attempts * attemptSeconds) / 60;
      expect(attemptSeconds).toBeGreaterThanOrEqual(
        slowestNormalDownloadSeconds * 4,
      );
      expect(jobMinutes).toBeGreaterThanOrEqual(
        slowAptMinutes + worstDownloadMinutes + normalMinutesOutsideTheInstall,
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
      "pnpm-lock.yaml",
      "tsconfig.base.json",
      "pnpm-workspace.yaml",
      ".github/workflows/sdk-packages.yml",
    ])("runs for a change to %s", (file) => {
      expect(filter.test(file)).toBe(true);
    });

    it("runs for a change to any script a package build runs", () => {
      for (const buildScript of BUILD_SCRIPTS as string[]) {
        expect(filter.test(buildScript), buildScript).toBe(true);
      }
    });

    it.each([
      "packages/web/src/App.tsx",
      "packages/web/package.json",
      "examples/embed/src/main.tsx",
      "sites/docs/docs/guides/public-api.md",
      "scripts/names-check.mjs",
      ".github/workflows/ci.yml",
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
    "hashes the dist folders and the tarballs, packed as a release packs them, of the %s build",
    (which) => {
      const start = workflow.indexOf(`Hash the ${which} build`);
      const step = workflow.slice(start, start + 1200);
      expect(step).toContain("packages/${package}/dist");
      expect(step).toContain(
        `node scripts/release/tarballs.mjs pack "\${RUNNER_TEMP}/${which}-tarballs"`,
      );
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
    const root = parse(read("pnpm-workspace.yaml")) as {
      packages: string[];
    };
    expect(root.packages.some((pattern) => pattern.includes("scripts"))).toBe(
      false,
    );
  });
});
