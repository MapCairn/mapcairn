// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  applyRelease,
  lockfileDrift,
  parseArguments,
  ReleaseError,
  realTools,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/apply.mjs";
import {
  npm,
  pnpm,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/tools.mjs";
import {
  readSdkState,
  readWorkspaceManifests,
  setReleaseInManifest,
  workspacePatterns,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/workspaces.mjs";
import {
  SDK_PACKAGES,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/sdkPackages.mjs";

const APPLY_SCRIPT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../scripts/release/apply.mjs",
);

const NOTES = `### What is new

**Selecting several features.** You can now hold Shift and click to add features to a selection. ([#49](https://github.com/MapCairn/mapcairn/pull/49))

### Thanks

Thank you to \`octo\`.
`;

const CHANGELOG = "# Changelog\n\nWhat changed in each release.\n";

const SDK: string[] = SDK_PACKAGES;
const folders: string[] = [];

afterEach(() => {
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

function git(root: string, ...args: string[]): string {
  const result = spawnSync(
    "git",
    [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.test",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    { cwd: root, encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(result.stderr);
  }
  return result.stdout.trim();
}

function write(root: string, file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function manifest(name: string, version: string, extra: object = {}): string {
  return `${JSON.stringify({ name, version, ...extra }, null, 2)}\n`;
}

const sdkDependencies = (range: string) => ({
  "@mapcairn/core": range,
  "@mapcairn/theme": range,
});

/** A repository shaped like this one: five SDK packages, a host and an example. */
function repository(
  options: { versions?: Record<string, string>; changelog?: string } = {},
): string {
  const root = mkdtempSync(path.join(tmpdir(), "mapcairn-apply-"));
  folders.push(root);
  write(root, "package.json", manifest("mapcairn", "1.0.0", { private: true }));
  write(
    root,
    "pnpm-workspace.yaml",
    "packages:\n  - packages/*\n  - examples/*\n",
  );
  for (const name of SDK) {
    write(
      root,
      `packages/${name}/package.json`,
      manifest(`@mapcairn/${name}`, options.versions?.[name] ?? "0.0.0", {
        dependencies:
          name === "map"
            ? { ...sdkDependencies("0.0.0"), "left-pad": "^1.0.0" }
            : { "left-pad": "^1.0.0" },
        peerDependencies: name === "map" ? { react: "^19.0.0" } : {},
      }),
    );
  }
  write(
    root,
    "packages/web/package.json",
    manifest("@mapcairn/web", "1.0.0", {
      private: true,
      dependencies: { ...sdkDependencies("0.0.0"), "@mapcairn/map": "0.0.0" },
    }),
  );
  write(
    root,
    "examples/embed/package.json",
    manifest("@mapcairn/example-embed", "1.0.0", {
      private: true,
      devDependencies: { "@mapcairn/core": "0.0.0" },
    }),
  );
  write(root, "pnpm-lock.yaml", '{ "lock": 1 }\n');
  write(root, "CHANGELOG.md", options.changelog ?? CHANGELOG);
  git(root, "init", "-q", "-b", "main");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "chore: fixture");
  return root;
}

function read(root: string, file: string): string {
  return readFileSync(path.join(root, file), "utf8");
}

function fakeTools(
  overrides: Partial<{
    ok: boolean;
    stderr: string;
    dirty: string | null;
    touchLock: boolean;
    lockAfter: string;
    throws: string;
    subjects: string[];
  }> = {},
) {
  const calls: string[] = [];
  return {
    calls,
    tools: {
      dirtyFiles: () => (overrides.dirty === undefined ? "" : overrides.dirty),
      install: (root: string) => {
        calls.push(root);
        if (overrides.throws !== undefined) {
          throw new Error(overrides.throws);
        }
        if (overrides.lockAfter !== undefined) {
          writeFileSync(path.join(root, "pnpm-lock.yaml"), overrides.lockAfter);
        }
        if (overrides.touchLock) {
          writeFileSync(path.join(root, "pnpm-lock.yaml"), '{ "lock": 2 }\n');
        }
        return { ok: overrides.ok ?? true, stderr: overrides.stderr ?? "" };
      },
      today: () => "2026-12-02",
      subjectsFor: () =>
        overrides.subjects === undefined
          ? undefined
          : () => overrides.subjects as string[],
    },
  };
}

describe("setReleaseInManifest", () => {
  it("raises an SDK package's version and every internal range in every dependency block", () => {
    const text = manifest("@mapcairn/map", "0.0.0", {
      dependencies: { "@mapcairn/core": "^0.0.0", "left-pad": "^1.0.0" },
      devDependencies: { "@mapcairn/theme": "^0.0.0" },
      peerDependencies: { "@mapcairn/sdk": "^0.0.0" },
      optionalDependencies: { "@mapcairn/core": "^0.0.0" },
    });
    const next = JSON.parse(setReleaseInManifest(text, "0.1.0"));
    expect(next).toMatchObject({
      version: "0.1.0",
      dependencies: { "@mapcairn/core": "0.1.0", "left-pad": "^1.0.0" },
      devDependencies: { "@mapcairn/theme": "0.1.0" },
      peerDependencies: { "@mapcairn/sdk": "0.1.0" },
      optionalDependencies: { "@mapcairn/core": "0.1.0" },
    });
  });

  it("uses the exact version for a prerelease too", () => {
    const text = manifest("@mapcairn/map", "0.0.0", {
      dependencies: { "@mapcairn/core": "^0.0.0" },
    });
    expect(
      JSON.parse(setReleaseInManifest(text, "0.1.0-rc.1")).dependencies[
        "@mapcairn/core"
      ],
    ).toBe("0.1.0-rc.1");
  });

  it("leaves a private workspace's own version alone, and keeps tab indentation and key order", () => {
    const text = JSON.stringify(
      {
        version: "1.0.0",
        name: "@mapcairn/web",
        dependencies: { "@mapcairn/core": "^0.0.0" },
      },
      null,
      "\t",
    );
    const next = setReleaseInManifest(`${text}\n`, "0.1.0");
    expect(next).toBe(`${text.replace("^0.0.0", "0.1.0")}\n`);
  });

  it("returns an unrelated manifest as it was", () => {
    const text = manifest("left-pad", "1.0.0", {
      dependencies: { a: "^1.0.0" },
    });
    expect(setReleaseInManifest(text, "0.1.0")).toBe(text);
  });

  it("rejects something that is not a version", () => {
    expect(() => setReleaseInManifest("{}", "v1")).toThrow("not a version");
  });
});

describe("workspaces", () => {
  it("reads every workspace manifest and the shared version", () => {
    const root = repository();
    expect(
      readWorkspaceManifests(root).map((entry: { file: string }) => entry.file),
    ).toEqual([
      "packages/adapter-maplibre/package.json",
      "packages/core/package.json",
      "packages/map/package.json",
      "packages/sdk/package.json",
      "packages/theme/package.json",
      "packages/web/package.json",
      "examples/embed/package.json",
    ]);
    expect(readSdkState(root)).toMatchObject({
      consistent: true,
      version: "0.0.0",
      rangeProblems: [],
    });
  });

  it("reports versions that differ, and ranges that do not match the version", () => {
    const root = repository({ versions: { theme: "0.0.1" } });
    expect(readSdkState(root)).toMatchObject({
      consistent: false,
      version: null,
    });
    const fine = repository();
    write(
      fine,
      "packages/web/package.json",
      manifest("@mapcairn/web", "1.0.0", {
        dependencies: { "@mapcairn/core": "^0.5.0" },
      }),
    );
    expect(readSdkState(fine).rangeProblems).toEqual([
      "packages/web/package.json: dependencies @mapcairn/core is ^0.5.0, expected 0.0.0",
    ]);
  });

  it("reads the patterns under packages, quoted or not, and stops at the next key", () => {
    expect(
      workspacePatterns(
        "# settings\npackages:\n  - \"packages/*\"\n  # a comment\n  - examples/*\n  - 'sites/*' # last\n\nshamefullyHoist: true\n  - not/this\n",
      ),
    ).toEqual(["packages/*", "examples/*", "sites/*"]);
    expect(workspacePatterns("shamefullyHoist: true\n")).toEqual([]);
  });

  it("reads a root with no workspaces and a missing folder", () => {
    const root = mkdtempSync(path.join(tmpdir(), "mapcairn-empty-"));
    folders.push(root);
    write(
      root,
      "pnpm-workspace.yaml",
      "packages:\n  - packages/*\n  - tools\n",
    );
    expect(readWorkspaceManifests(root)).toEqual([]);
    write(root, "pnpm-workspace.yaml", "{}\n");
    expect(readWorkspaceManifests(root)).toEqual([]);
  });
});

describe("applyRelease", () => {
  it("sets the five versions and every internal range in all seven workspaces", () => {
    const root = repository();
    const { tools, calls } = fakeTools();
    const result = applyRelease({
      root,
      version: "0.1.0",
      notes: NOTES,
      tools,
    });
    expect(result).toMatchObject({
      version: "0.1.0",
      date: "2026-12-02",
      dryRun: false,
    });
    expect(result.files).toEqual([
      "packages/adapter-maplibre/package.json",
      "packages/core/package.json",
      "packages/map/package.json",
      "packages/sdk/package.json",
      "packages/theme/package.json",
      "packages/web/package.json",
      "examples/embed/package.json",
      "CHANGELOG.md",
      "pnpm-lock.yaml",
    ]);
    for (const name of SDK) {
      expect(
        JSON.parse(read(root, `packages/${name}/package.json`)).version,
      ).toBe("0.1.0");
    }
    expect(
      JSON.parse(read(root, "packages/map/package.json")).dependencies,
    ).toEqual({
      "@mapcairn/core": "0.1.0",
      "@mapcairn/theme": "0.1.0",
      "left-pad": "^1.0.0",
    });
    const web = JSON.parse(read(root, "packages/web/package.json"));
    expect(web.version).toBe("1.0.0");
    expect(web.dependencies["@mapcairn/map"]).toBe("0.1.0");
    expect(
      JSON.parse(read(root, "examples/embed/package.json")).devDependencies[
        "@mapcairn/core"
      ],
    ).toBe("0.1.0");
    expect(
      JSON.parse(read(root, "packages/map/package.json")).peerDependencies,
    ).toEqual({ react: "^19.0.0" });
    expect(readSdkState(root)).toMatchObject({
      consistent: true,
      version: "0.1.0",
      rangeProblems: [],
    });
    expect(calls).toEqual([root]);
  });

  it("uses exact internal ranges for a prerelease", () => {
    const root = repository();
    applyRelease({
      root,
      version: "0.1.0-rc.1",
      notes: NOTES,
      tools: fakeTools().tools,
    });
    expect(
      JSON.parse(read(root, "packages/web/package.json")).dependencies[
        "@mapcairn/core"
      ],
    ).toBe("0.1.0-rc.1");
  });

  it("puts the notes under the version heading, above earlier versions", () => {
    const root = repository();
    const { tools } = fakeTools();
    applyRelease({ root, version: "0.1.0", notes: NOTES, tools });
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "chore(release): v0.1.0");
    applyRelease({
      root,
      version: "0.1.1",
      notes: "### What got better\n\n- Faster.\n",
      date: "2026-12-09",
      tools,
    });
    const changelog = read(root, "CHANGELOG.md");
    expect(changelog).toBe(
      `${CHANGELOG}\n## 0.1.1 (2026-12-09)\n\n### What got better\n\n- Faster.\n\n## 0.1.0 (2026-12-02)\n\n${NOTES.trim()}\n`,
    );
  });

  it("writes nothing and installs nothing on a dry run, and still checks everything", () => {
    const root = repository();
    const { tools, calls } = fakeTools();
    const result = applyRelease({
      root,
      version: "0.1.0",
      notes: NOTES,
      dryRun: true,
      tools,
    });
    expect(result.dryRun).toBe(true);
    expect(result.files).toContain("CHANGELOG.md");
    expect(git(root, "status", "--porcelain")).toBe("");
    expect(calls).toEqual([]);
    expect(() =>
      applyRelease({
        root,
        version: "0.0.0",
        notes: NOTES,
        dryRun: true,
        tools,
      }),
    ).toThrow("not newer");
  });

  it("refuses a version that is not newer, an invalid one and an earlier prerelease", () => {
    const root = repository({
      versions: {
        "adapter-maplibre": "0.2.0",
        core: "0.2.0",
        map: "0.2.0",
        sdk: "0.2.0",
        theme: "0.2.0",
      },
    });
    const { tools } = fakeTools();
    for (const version of ["0.2.0", "0.1.9", "0.2.0-rc.3"]) {
      expect(() =>
        applyRelease({ root, version, notes: NOTES, tools }),
      ).toThrow("not newer than the current version, 0.2.0");
    }
    expect(() =>
      applyRelease({ root, version: "v0.3.0", notes: NOTES, tools }),
    ).toThrow("not a version");
    expect(() =>
      applyRelease({ root, version: "0.3.0-rc", notes: NOTES, tools }),
    ).toThrow(ReleaseError);
  });

  it("refuses when the five versions differ", () => {
    const root = repository({ versions: { theme: "0.0.1" } });
    expect(() =>
      applyRelease({
        root,
        version: "0.1.0",
        notes: NOTES,
        tools: fakeTools().tools,
      }),
    ).toThrow("do not share one version");
  });

  it("refuses a dirty tree, and a tree git cannot read", () => {
    const root = repository();
    expect(() =>
      applyRelease({
        root,
        version: "0.1.0",
        notes: NOTES,
        tools: fakeTools({ dirty: " M a.txt" }).tools,
      }),
    ).toThrow("uncommitted changes");
    expect(() =>
      applyRelease({
        root,
        version: "0.1.0",
        notes: NOTES,
        tools: fakeTools({ dirty: null }).tools,
      }),
    ).toThrow("could not say");
  });

  it("refuses on a real dirty tree and passes on a clean one", () => {
    const root = repository();
    expect(realTools.dirtyFiles(root)).toBe("");
    write(root, "stray.txt", "x");
    expect(realTools.dirtyFiles(root)).toContain("stray.txt");
    expect(() =>
      applyRelease({
        root,
        version: "0.1.0",
        notes: NOTES,
        dryRun: true,
        tools: { ...realTools, install: fakeTools().tools.install },
      }),
    ).toThrow("uncommitted changes");
    expect(realTools.dirtyFiles(path.join(root, "missing"))).toBeNull();
  });

  it("refuses empty notes, and notes with their own version heading", () => {
    const root = repository();
    const { tools } = fakeTools();
    expect(() =>
      applyRelease({ root, version: "0.1.0", notes: "  \n", tools }),
    ).toThrow("empty");
    expect(() =>
      applyRelease({
        root,
        version: "0.1.0",
        notes: `## 0.1.0 (2026-12-01)\n\n${NOTES}`,
        tools,
      }),
    ).toThrow("adds the version heading");
  });

  it("refuses notes that fail the notes check, and leaves every file alone", () => {
    const root = repository();
    const { tools, calls } = fakeTools();
    expect(() =>
      applyRelease({
        root,
        version: "0.1.0",
        notes: "### What is new\n\n- feat: add a thing, thanks @someone\n",
        tools,
      }),
    ).toThrow(
      /fail the notes check:\n {2}CHANGELOG\.md:\d+: A line that starts like a commit subject/,
    );
    expect(git(root, "status", "--porcelain")).toBe("");
    expect(calls).toEqual([]);
  });

  it("refuses a version the changelog already has, and a missing changelog", () => {
    const root = repository({
      changelog: `${CHANGELOG}\n## 0.1.0 (2026-11-01)\n\n### Thanks\n\nHi.\n`,
    });
    expect(() =>
      applyRelease({
        root,
        version: "0.1.0",
        notes: NOTES,
        tools: fakeTools().tools,
      }),
    ).toThrow("already has a section for 0.1.0");
    const bare = repository();
    rmSync(path.join(bare, "CHANGELOG.md"));
    expect(() =>
      applyRelease({
        root: bare,
        version: "0.1.0",
        notes: NOTES,
        tools: fakeTools().tools,
      }),
    ).toThrow("CHANGELOG.md does not exist");
  });

  it("puts every file back when pnpm install fails", () => {
    const root = repository();
    const { tools } = fakeTools({
      ok: false,
      stderr: "network down\n",
      touchLock: true,
    });
    expect(() =>
      applyRelease({ root, version: "0.1.0", notes: NOTES, tools }),
    ).toThrow(
      /pnpm install failed:\nnetwork down\nEvery file was put back as it was\. Run `pnpm install --frozen-lockfile --ignore-scripts`/,
    );
    expect(git(root, "status", "--porcelain")).toBe("");
  });

  it("puts every file back, and says to run pnpm install, when the install throws", () => {
    const root = repository();
    const { tools } = fakeTools({ throws: "spawn failed", touchLock: true });
    expect(() =>
      applyRelease({ root, version: "0.1.0", notes: NOTES, tools }),
    ).toThrow(
      /spawn failed\nEvery file was put back as it was\. Run `pnpm install --frozen-lockfile --ignore-scripts`/,
    );
    expect(git(root, "status", "--porcelain")).toBe("");
  });

  it("lists lockfile paths that changed beyond the workspaces", () => {
    const root = repository();
    const lock = (core: string, leftPad: string) =>
      `lockfileVersion: "9.0"\nimporters:\n  packages/core:\n    dependencies:\n      left-pad:\n        specifier: ^1.0.0\n        version: ${core}\npackages:\n  left-pad@${leftPad}:\n    resolution: { integrity: sha512-a }\nsnapshots:\n  left-pad@${leftPad}: {}\n`;
    write(root, "pnpm-lock.yaml", lock("0.0.0", "1.0.0"));
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "chore: lock");
    const { tools } = fakeTools({ lockAfter: lock("0.1.0", "1.0.1") });
    const result = applyRelease({
      root,
      version: "0.1.0",
      notes: NOTES,
      tools,
    });
    expect(result.lockfileDrift).toEqual([
      "packages/left-pad@1.0.0",
      "packages/left-pad@1.0.1",
      "snapshots/left-pad@1.0.0",
      "snapshots/left-pad@1.0.1",
    ]);
  });

  it("reports no drift when only the workspaces changed", () => {
    const root = repository();
    const lock = (core: string) =>
      `lockfileVersion: "9.0"\nimporters:\n  packages/core:\n    dependencies:\n      "@mapcairn/core":\n        specifier: ${core}\n        version: link:../core\n`;
    write(root, "pnpm-lock.yaml", lock("0.0.0"));
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "chore: lock");
    const result = applyRelease({
      root,
      version: "0.1.0",
      notes: NOTES,
      tools: fakeTools({ lockAfter: lock("0.1.0") }).tools,
    });
    expect(result.lockfileDrift).toEqual([]);
  });

  it("reports a changed lockfile version, and ignores a lockfile it cannot read", () => {
    expect(
      lockfileDrift('{"lockfileVersion": 0}', '{"lockfileVersion": 1}', []),
    ).toEqual(["lockfileVersion"]);
    expect(lockfileDrift("{", "{}", [])).toEqual([]);
    expect(lockfileDrift("a: [", "{}", [])).toEqual([]);
  });

  it("fails notes that repeat a commit subject, as lint would later", () => {
    const root = repository();
    const { tools, calls } = fakeTools({
      subjects: ["feat(map): add multi-select (#1)"],
    });
    expect(() =>
      applyRelease({
        root,
        version: "0.1.0",
        notes: "### What is new\n\n- Add multi-select\n",
        tools,
      }),
    ).toThrow(/repeats a commit subject word for word/);
    expect(calls).toEqual([]);
    expect(() =>
      applyRelease({ root, version: "0.1.0", notes: NOTES, tools }),
    ).not.toThrow();
  });

  it("restores a missing lockfile situation without writing one", () => {
    const root = repository();
    git(root, "rm", "-q", "pnpm-lock.yaml");
    git(root, "commit", "-q", "-m", "chore: drop lock");
    const { tools } = fakeTools({ ok: false });
    expect(() =>
      applyRelease({ root, version: "0.1.0", notes: NOTES, tools }),
    ).toThrow(ReleaseError);
    expect(git(root, "status", "--porcelain")).toBe("");
  });
});

describe("parseArguments", () => {
  it("reads the version, the notes file and the flags in any order", () => {
    expect(parseArguments(["0.1.0", "notes.md"])).toEqual({
      version: "0.1.0",
      notesFile: "notes.md",
      dryRun: false,
      date: null,
    });
    expect(
      parseArguments([
        "--dry-run",
        "0.1.0",
        "--date",
        "2026-12-01",
        "notes.md",
      ]),
    ).toEqual({
      version: "0.1.0",
      notesFile: "notes.md",
      dryRun: true,
      date: "2026-12-01",
    });
  });

  it("rejects missing or extra arguments, an unknown option and a bad date", () => {
    for (const argv of [
      [],
      ["0.1.0"],
      ["a", "b", "c"],
      ["a", "b", "--force"],
      ["a", "b", "--date"],
      ["a", "b", "--date", "tomorrow"],
    ]) {
      expect(parseArguments(argv)).toHaveProperty("error");
    }
  });
});

describe("realTools", () => {
  it("reads commit subjects only where the history is complete", () => {
    const root = repository();
    expect(typeof realTools.subjectsFor(root)).toBe("function");
    const plain = mkdtempSync(path.join(tmpdir(), "mapcairn-nogit-"));
    folders.push(plain);
    expect(realTools.subjectsFor(plain)).toBeUndefined();
  });

  it("gives today's date as YYYY-MM-DD", () => {
    expect(realTools.today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("pnpm", () => {
  it("runs pnpm without a shell", () => {
    const result = pnpm(["--version"], tmpdir());
    expect(result.ok).toBe(true);
    expect(result.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });
});

describe("npm", () => {
  it("runs npm without a shell", () => {
    const result = npm(["--version"], tmpdir());
    expect(result.ok).toBe(true);
    expect(result.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });
});

describe("the apply script", () => {
  function runScript(...args: string[]) {
    return spawnSync(process.execPath, [APPLY_SCRIPT, ...args], {
      encoding: "utf8",
    });
  }

  it("shows its usage on a wrong call", () => {
    const result = runScript("0.1.0");
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Usage: release:apply");
  });

  it("reports a notes file it cannot read", () => {
    const result = runScript(
      "0.0.0",
      path.join(tmpdir(), "mapcairn-missing-notes.md"),
      "--dry-run",
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("ENOENT");
  });
});

describe("applyRelease with the real pnpm", () => {
  it("leaves a lockfile that matches the new versions and ranges", () => {
    const root = mkdtempSync(path.join(tmpdir(), "mapcairn-real-apply-"));
    folders.push(root);
    write(
      root,
      "package.json",
      manifest("fixture", "1.0.0", { private: true }),
    );
    write(
      root,
      "pnpm-workspace.yaml",
      "packages:\n  - packages/*\nlinkWorkspacePackages: true\n",
    );
    write(
      root,
      "packages/core/package.json",
      manifest("@mapcairn/core", "0.0.0"),
    );
    write(
      root,
      "packages/map/package.json",
      manifest("@mapcairn/map", "0.0.0", {
        dependencies: { "@mapcairn/core": "^0.0.0" },
      }),
    );
    write(
      root,
      "packages/theme/package.json",
      manifest("@mapcairn/theme", "0.0.0"),
    );
    write(
      root,
      "packages/adapter-maplibre/package.json",
      manifest("@mapcairn/adapter-maplibre", "0.0.0", {
        dependencies: { "@mapcairn/core": "0.0.0", "@mapcairn/theme": "0.0.0" },
      }),
    );
    write(
      root,
      "packages/sdk/package.json",
      manifest("@mapcairn/sdk", "0.0.0", {
        dependencies: {
          "@mapcairn/adapter-maplibre": "0.0.0",
          "@mapcairn/core": "0.0.0",
          "@mapcairn/map": "0.0.0",
          "@mapcairn/theme": "0.0.0",
        },
      }),
    );
    write(root, "CHANGELOG.md", CHANGELOG);
    write(root, ".gitignore", "node_modules\n");
    expect(pnpm(["install", "--ignore-scripts"], root).ok).toBe(true);
    git(root, "init", "-q", "-b", "main");
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "chore: fixture");

    applyRelease({ root, version: "0.1.0", notes: NOTES, date: "2026-12-01" });

    const lock = parse(read(root, "pnpm-lock.yaml"));
    expect(
      lock.importers["packages/map"].dependencies["@mapcairn/core"].specifier,
    ).toBe("0.1.0");
    expect(
      lock.importers["packages/sdk"].dependencies["@mapcairn/theme"].specifier,
    ).toBe("0.1.0");
    expect(
      pnpm(["install", "--frozen-lockfile", "--ignore-scripts"], root).ok,
    ).toBe(true);
  }, 120_000);
});
