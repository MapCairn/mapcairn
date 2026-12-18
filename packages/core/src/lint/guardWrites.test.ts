// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  describeError,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/agents/guardAgents.mjs";
import {
  checkAllowlist,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/agents/guardAllowlist.mjs";
import {
  main,
  readInput,
  runHookSafely,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/agents/guardHook.mjs";
import {
  projectOf,
  resolvePath,
  show,
  ZONE,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/agents/guardPaths.mjs";
import {
  decide,
  READ_ONLY_AGENTS,
  runHook,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/agents/guardWrites.mjs";
import {
  FROM_PROJECT,
  FROM_WORKTREE,
  FROM_WORKTREE_PACKAGE,
  FROM_WORKTREES_FOLDER,
  WINDOWS_FROM_PROJECT,
  WINDOWS_FROM_WORKTREE,
} from "./guardRefusals";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Spawning node can be slow while coverage runs in parallel. */
const CHILD_TIMEOUT_MS = 30_000;

type Platform = "linux" | "darwin" | "win32";

interface Decision {
  allow: boolean;
  reason?: string;
}

interface Place {
  platform: Platform;
  root: string;
}

const LINUX: Place = { platform: "linux", root: "/home/dev/mapcairn" };
const MAC: Place = { platform: "darwin", root: "/Users/dev/mapcairn" };
const WINDOWS: Place = { platform: "win32", root: "C:\\Users\\dev\\mapcairn" };

interface Options {
  agent?: string | undefined;
  cwd?: string;
  place?: Place;
  realpath?: (p: string) => string;
  tempDirs?: string[];
  readText?: (file: string) => string | undefined;
}

function call(
  toolName: string,
  toolInput: Record<string, unknown>,
  options: Options = {},
): Decision {
  const place = options.place ?? LINUX;
  const agent = "agent" in options ? options.agent : "fresh-eyes-reviewer";
  return decide(
    {
      tool_name: toolName,
      tool_input: toolInput,
      cwd: options.cwd ?? place.root,
      ...(agent === undefined ? {} : { agent_type: agent }),
    },
    {
      projectDir: place.root,
      platform: place.platform,
      realpath: options.realpath ?? ((p: string) => p),
      tempDirs: options.tempDirs ?? ["/tmp"],
      ...(options.readText === undefined ? {} : { readText: options.readText }),
    },
  );
}

function edit(filePath: unknown, options: Options = {}): Decision {
  return call("Edit", { file_path: filePath }, options);
}

function bash(command: string, options: Options = {}): Decision {
  return call("Bash", { command }, options);
}

/** A worktree folder inside the project, as a person on that system writes it. */
function worktree(place: Place, name = "review-12"): string {
  const sep = place.platform === "win32" ? "\\" : "/";
  return [place.root, ".claude", "worktrees", name].join(sep);
}

describe("which agents the guard covers", () => {
  it("names the six read-only reviewers and not the implementer", () => {
    expect([...READ_ONLY_AGENTS].sort()).toEqual([
      "architecture-reviewer",
      "fresh-eyes-reviewer",
      "lean-reviewer",
      "security-reviewer",
      "test-reviewer",
      "ux-reviewer",
    ]);
  });

  it.each([
    ["the main session", undefined],
    ["the implementer", "implementer"],
    ["an agent the guard does not list", "ui-verifier"],
  ])("never blocks %s", (_name, agent) => {
    expect(edit("/etc/hosts", { agent }).allow).toBe(true);
    expect(bash("git push", { agent }).allow).toBe(true);
    expect(bash("rm -rf /home/dev", { agent }).allow).toBe(true);
  });

  it.each(READ_ONLY_AGENTS as string[])(
    "blocks %s outside a worktree",
    (agent) => {
      expect(edit("/home/dev/mapcairn/AGENTS.md", { agent }).allow).toBe(false);
      expect(bash("git commit -m x", { agent }).allow).toBe(false);
    },
  );

  it("leaves tools that do not write alone", () => {
    expect(call("Read", { file_path: "/etc/hosts" }).allow).toBe(true);
    expect(call("Grep", { pattern: "x" }).allow).toBe(true);
  });
});

describe("Edit, Write and NotebookEdit path check", () => {
  it.each([
    [
      "Linux absolute",
      LINUX,
      "/home/dev/mapcairn/.claude/worktrees/review-12/src/a.ts",
    ],
    [
      "macOS absolute",
      MAC,
      "/Users/dev/mapcairn/.claude/worktrees/review-12/src/a.ts",
    ],
    [
      "Windows backslashes",
      WINDOWS,
      "C:\\Users\\dev\\mapcairn\\.claude\\worktrees\\review-12\\src\\a.ts",
    ],
    [
      "Windows forward slashes",
      WINDOWS,
      "C:/Users/dev/mapcairn/.claude/worktrees/review-12/src/a.ts",
    ],
    [
      "Windows lower-case drive",
      WINDOWS,
      "c:\\Users\\dev\\mapcairn\\.claude\\worktrees\\review-12\\a.ts",
    ],
    [
      "Windows mixed separators",
      WINDOWS,
      "C:\\Users\\dev/mapcairn\\.claude/worktrees\\review-12/a.ts",
    ],
    [
      "Windows Git Bash form",
      WINDOWS,
      "/c/Users/dev/mapcairn/.claude/worktrees/review-12/a.ts",
    ],
    [
      "Windows extended-length prefix",
      WINDOWS,
      "\\\\?\\C:\\Users\\dev\\mapcairn\\.claude\\worktrees\\review-12\\a.ts",
    ],
    [
      "Windows paths ignore case",
      WINDOWS,
      "C:\\USERS\\DEV\\MAPCAIRN\\.Claude\\Worktrees\\review-12\\a.ts",
    ],
    [
      "macOS paths ignore case",
      MAC,
      "/users/dev/MapCairn/.CLAUDE/Worktrees/review-12/a.ts",
    ],
    [
      "doubled and dotted segments",
      LINUX,
      "/home/dev/mapcairn/./.claude//worktrees/review-12/./src/a.ts",
    ],
    [
      "a dot-dot that stays inside",
      LINUX,
      "/home/dev/mapcairn/.claude/worktrees/review-12/src/../a.ts",
    ],
    [
      "a relative path from the project root",
      LINUX,
      ".claude/worktrees/review-12/a.ts",
    ],
  ] as [string, Place, string][])("allows %s", (_name, place, filePath) => {
    expect(edit(filePath, { place }).allow).toBe(true);
  });

  it("resolves a relative path against the working directory", () => {
    const place = LINUX;
    const cwd = worktree(place);
    expect(edit("src/a.ts", { place, cwd }).allow).toBe(true);
    expect(edit("../../../AGENTS.md", { place, cwd }).allow).toBe(false);
  });

  it.each([
    ["a file in the project", LINUX, "/home/dev/mapcairn/AGENTS.md"],
    [
      "a file in the project on macOS",
      MAC,
      "/Users/dev/mapcairn/packages/core/src/a.ts",
    ],
    [
      "a file in the project on Windows",
      WINDOWS,
      "C:\\Users\\dev\\mapcairn\\AGENTS.md",
    ],
    [
      "the worktrees folder itself",
      LINUX,
      "/home/dev/mapcairn/.claude/worktrees",
    ],
    [
      "a worktree folder itself",
      LINUX,
      "/home/dev/mapcairn/.claude/worktrees/review-12",
    ],
    ["a settings file", LINUX, "/home/dev/mapcairn/.claude/settings.json"],
    [
      "a dot-dot that leaves the worktrees folder",
      LINUX,
      "/home/dev/mapcairn/.claude/worktrees/review-12/../../../AGENTS.md",
    ],
    [
      "a dot-dot sitting next to the folder",
      LINUX,
      "/home/dev/mapcairn/.claude/worktrees/../AGENTS.md",
    ],
    [
      "a Windows dot-dot",
      WINDOWS,
      "C:\\Users\\dev\\mapcairn\\.claude\\worktrees\\..\\AGENTS.md",
    ],
    [
      "a Windows dot-dot past the drive root",
      WINDOWS,
      "C:\\..\\..\\Users\\dev\\mapcairn\\AGENTS.md",
    ],
    [
      "another drive",
      WINDOWS,
      "D:\\mapcairn\\.claude\\worktrees\\review-12\\a.ts",
    ],
    [
      "another project's worktree",
      LINUX,
      "/home/dev/other/.claude/worktrees/review-12/a.ts",
    ],
    [
      "a similar folder name",
      LINUX,
      "/home/dev/mapcairn/.claude/worktrees-old/review-12/a.ts",
    ],
    [
      "a worktrees folder one level down",
      LINUX,
      "/home/dev/mapcairn/packages/.claude/worktrees/review-12/a.ts",
    ],
    ["a system file", LINUX, "/etc/hosts"],
    ["a temporary file", LINUX, "/tmp/scratch.ts"],
    ["a home-relative path", LINUX, "~/.claude/worktrees/review-12/a.ts"],
    ["a variable path", LINUX, "$HOME/.claude/worktrees/review-12/a.ts"],
    ["a relative path from the project root", LINUX, "AGENTS.md"],
    [
      "Linux paths are case-sensitive",
      LINUX,
      "/home/dev/mapcairn/.CLAUDE/Worktrees/review-12/a.ts",
    ],
    [
      "a Windows Git Bash path on another system",
      LINUX,
      "/c/Users/dev/mapcairn/.claude/worktrees/review-12/a.ts",
    ],
  ] as [string, Place, string][])("blocks %s", (_name, place, filePath) => {
    const decision = edit(filePath, { place });
    expect(decision.allow).toBe(false);
    expect(decision.reason).toMatch(/\.claude\/worktrees/);
  });

  it.each([undefined, null, "", 12, {}])(
    "blocks a missing or odd path (%j)",
    (value) => {
      expect(edit(value).allow).toBe(false);
    },
  );

  it("checks Write, MultiEdit and NotebookEdit the same way", () => {
    const inside = ".claude/worktrees/review-12/a.ts";
    expect(call("Write", { file_path: inside }).allow).toBe(true);
    expect(call("Write", { file_path: "AGENTS.md" }).allow).toBe(false);
    expect(call("MultiEdit", { file_path: "AGENTS.md" }).allow).toBe(false);
    expect(call("NotebookEdit", { notebook_path: inside }).allow).toBe(true);
    expect(call("NotebookEdit", { notebook_path: "a.ipynb" }).allow).toBe(
      false,
    );
  });

  it("follows a symbolic link out of the worktree", () => {
    const link = "/home/dev/mapcairn/.claude/worktrees/review-12/link";
    const realpath = (p: string) =>
      p.startsWith(link) ? p.replace(link, "/etc") : p;
    expect(edit(`${link}/hosts`, { realpath }).allow).toBe(false);
    expect(edit(`${link}/hosts`).allow).toBe(true);
  });

  it("follows a real symbolic link on this system", () => {
    const base = realpathSync.native(
      mkdtempSync(path.join(tmpdir(), "guard-")),
    );
    try {
      const inside = path.join(base, ".claude", "worktrees", "review-12");
      mkdirSync(inside, { recursive: true });
      mkdirSync(path.join(base, "outside"));
      symlinkSync(path.join(base, "outside"), path.join(inside, "link"), "dir");
      const place = { platform: process.platform as Platform, root: base };
      const decide2 = (file: string) =>
        decide(
          {
            tool_name: "Write",
            tool_input: { file_path: file },
            cwd: base,
            agent_type: "fresh-eyes-reviewer",
          },
          { projectDir: place.root, platform: place.platform },
        ) as Decision;
      expect(decide2(path.join(inside, "new.ts")).allow).toBe(true);
      expect(decide2(path.join(inside, "link", "new.ts")).allow).toBe(false);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});

/**
 * The `.git` files of the registered worktrees the refusal lists use, so a
 * refusal from inside one is the command's and not the folder's.
 */
const REGISTERED: Record<string, string> = {
  [`${LINUX.root}/.claude/worktrees/review-12/.git`]: `gitdir: ${LINUX.root}/.git/worktrees/review-12\n`,
  "c:/Users/dev/mapcairn/.claude/worktrees/x/.git":
    "gitdir: C:/Users/dev/mapcairn/.git/worktrees/x\n",
};

function registered(file: string): string | undefined {
  return REGISTERED[file] ?? REGISTERED[file.replace(/^C:/, "c:")];
}

describe("the shell attacks the older rules refused, refused by the allowlist alone", () => {
  const lists: [string, string[], Options][] = [
    ["from the project folder", FROM_PROJECT, {}],
    ["from a registered worktree", FROM_WORKTREE, { cwd: worktree(LINUX) }],
    [
      "from the folder that holds the worktrees",
      FROM_WORKTREES_FOLDER,
      { cwd: `${LINUX.root}/.claude/worktrees` },
    ],
    [
      "from a package folder of a registered worktree",
      FROM_WORKTREE_PACKAGE,
      { cwd: `${worktree(LINUX)}/packages/core` },
    ],
    [
      "from the project folder on Windows",
      WINDOWS_FROM_PROJECT,
      { place: WINDOWS },
    ],
    [
      "from a registered worktree on Windows",
      WINDOWS_FROM_WORKTREE,
      { place: WINDOWS, cwd: worktree(WINDOWS, "x") },
    ],
  ];

  it("finds the worktrees registered, so the refusals below are the commands'", () => {
    const options = { readText: registered, agent: "test-reviewer" };
    expect(
      bash("pnpm exec vitest run", { ...options, cwd: worktree(LINUX) }).allow,
    ).toBe(true);
    expect(
      bash("pnpm exec vitest run", {
        ...options,
        place: WINDOWS,
        cwd: worktree(WINDOWS, "x"),
      }).allow,
    ).toBe(true);
  });

  describe.each(lists)("%s", (_where, commands, options) => {
    it.each(READ_ONLY_AGENTS as string[])(
      "refuses every one for %s",
      (agent) => {
        const allowed = commands.filter(
          (command) =>
            bash(command, { ...options, agent, readText: registered }).allow,
        );
        expect(allowed).toEqual([]);
      },
    );
  });

  it("says why, and what the reviewer should do instead", () => {
    const decision = bash("git stash");
    expect(decision.reason).toContain("fresh-eyes-reviewer");
    expect(decision.reason).toMatch(/read-only/);
    expect(decision.reason).toMatch(/report/i);
  });
});
describe("the hook entry fails closed for a guarded agent", () => {
  const env = { CLAUDE_PROJECT_DIR: REPO };
  const payload = (agent?: string) =>
    JSON.stringify({
      tool_name: "Bash",
      tool_input: { command: "git push" },
      cwd: REPO,
      agent_type: agent,
    });
  const failing = (calls: string[]) => async () => {
    calls.push("load");
    throw new Error("Cannot find module './guardAllowlist.mjs'");
  };

  it("blocks a guarded agent when the decision code cannot be loaded", async () => {
    const calls: string[] = [];
    const result = await runHookSafely(
      payload("lean-reviewer"),
      env,
      failing(calls),
    );
    expect(result.code).toBe(2);
    expect(result.message).toMatch(/lean-reviewer/);
    expect(result.message).toMatch(/could not load/i);
    expect(result.message).toMatch(/guardAllowlist/);
    expect(calls).toEqual(["load"]);
  });

  const hostile: [string, () => unknown][] = [
    ["a value with no prototype", () => Object.create(null)],
    [
      "a value whose toString throws",
      () => ({
        toString() {
          throw new Error("no");
        },
      }),
    ],
    [
      "an Error whose message getter throws",
      () => {
        const error = new Error("x");
        Object.defineProperty(error, "message", {
          get() {
            throw new Error("no");
          },
        });
        return error;
      },
    ],
  ];

  it.each(hostile)(
    "still blocks, with a message, when the load fails with %s",
    async (_name, make) => {
      const result = await runHookSafely(payload("lean-reviewer"), env, () =>
        Promise.reject(make()),
      );
      expect(result.code).toBe(2);
      expect(result.message).toMatch(/could not load/);
    },
  );

  it.each(hostile)(
    "still blocks, with a message, when the decision fails with %s",
    (_name, make) => {
      const raw = JSON.stringify({
        agent_type: "lean-reviewer",
        tool_name: "Write",
        tool_input: { file_path: `${REPO}/.claude/worktrees/a/b` },
        cwd: REPO,
      });
      const result = runHook(raw, env, {
        realpath: () => {
          throw make();
        },
      });
      expect(result.code).toBe(2);
      expect(result.message).toMatch(/could not decide/);
    },
  );

  it.each([
    ["an Error", new Error("boom"), "boom"],
    ["a string", "boom", "boom"],
    ["a value with no prototype", Object.create(null), "unknown error"],
  ])("describes %s", (_name, value, text) => {
    expect(describeError(value)).toBe(text);
  });

  it("does not load it, or block, for the main session or an unguarded agent", async () => {
    const calls: string[] = [];
    for (const agent of [undefined, "implementer", "ui-verifier"]) {
      expect(await runHookSafely(payload(agent), env, failing(calls))).toEqual({
        code: 0,
      });
    }
    expect(calls).toEqual([]);
  });

  it("keeps the warning and the pass for input it cannot read", async () => {
    const calls: string[] = [];
    const result = await runHookSafely("{not json", env, failing(calls));
    expect(result.code).toBe(0);
    expect(result.message).toMatch(/could not read the hook input/);
    expect(calls).toEqual([]);
  });

  it("returns the decision of the loaded code for a guarded agent", async () => {
    const result = await runHookSafely(payload("lean-reviewer"), env);
    expect(result.code).toBe(2);
    expect(result.message).toMatch(/push/);
  });

  it("main writes the message to the error output and returns the code", async () => {
    const written: string[] = [];
    const stdin = (async function* () {
      yield Buffer.from(payload("lean-reviewer"));
    })();
    const code = await main(
      stdin,
      { write: (t: string) => written.push(t) },
      env,
    );
    expect(code).toBe(2);
    expect(written.join("")).toMatch(/push/);
  });

  it.each(["guardWrites.mjs", "guardAllowlist.mjs", "guardPaths.mjs"])(
    "blocks a reviewer, and still passes the main session, when %s is missing",
    (missing) => {
      const base = mkdtempSync(path.join(tmpdir(), "guard-load-"));
      try {
        mkdirSync(path.join(base, "agents"));
        copyFileSync(
          path.join(REPO, "scripts/entryPoint.mjs"),
          path.join(base, "entryPoint.mjs"),
        );
        for (const file of [
          "guardHook.mjs",
          "guardAgents.mjs",
          "guardWrites.mjs",
          "guardAllowlist.mjs",
          "guardPaths.mjs",
        ].filter((name) => name !== missing)) {
          copyFileSync(
            path.join(REPO, "scripts/agents", file),
            path.join(base, "agents", file),
          );
        }
        const run = (agent?: string) =>
          spawnSync(
            process.execPath,
            [path.join(base, "agents/guardHook.mjs")],
            {
              input: payload(agent),
              encoding: "utf8",
              env: { ...process.env, CLAUDE_PROJECT_DIR: REPO },
              timeout: CHILD_TIMEOUT_MS,
            },
          );
        const reviewer = run("lean-reviewer");
        expect(reviewer.status).toBe(2);
        expect(reviewer.stderr).toMatch(/could not load/);
        expect(run().status).toBe(0);
      } finally {
        rmSync(base, { recursive: true, force: true });
      }
    },
  );

  it("blocks when run exactly as .claude/settings.json runs it", () => {
    const settings = JSON.parse(
      readFileSync(path.join(REPO, ".claude/settings.json"), "utf8"),
    ) as { hooks: { PreToolUse: { hooks: { command: string }[] }[] } };
    const command = settings.hooks.PreToolUse[0]?.hooks[0]?.command ?? "";
    const result = spawnSync("sh", ["-c", command], {
      input: payload("lean-reviewer"),
      encoding: "utf8",
      cwd: REPO,
      env: { ...process.env, CLAUDE_PROJECT_DIR: REPO },
      timeout: CHILD_TIMEOUT_MS,
    });
    expect(result.status).toBe(2);
  });
});

describe("running the script as a hook", () => {
  const SCRIPT = path.join(REPO, "scripts/agents/guardHook.mjs");

  function hook(input: unknown, raw?: string) {
    return spawnSync(process.execPath, [SCRIPT], {
      input: raw ?? JSON.stringify(input),
      encoding: "utf8",
      cwd: REPO,
      env: { ...process.env, CLAUDE_PROJECT_DIR: REPO },
      timeout: CHILD_TIMEOUT_MS,
    });
  }

  it("blocks with exit code 2 and the reason on standard error", () => {
    const result = hook({
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command: "git push" },
      cwd: REPO,
      agent_type: "lean-reviewer",
    });
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/push/);
  });

  it("allows with exit code 0 and no output", () => {
    const result = hook({
      tool_name: "Bash",
      tool_input: { command: "git status" },
      cwd: REPO,
      agent_type: "lean-reviewer",
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
  });

  it("does nothing for the main session", () => {
    const result = hook({
      tool_name: "Bash",
      tool_input: { command: "git push" },
      cwd: REPO,
    });
    expect(result.status).toBe(0);
  });

  it("works from a folder below the project, as the committed command runs it", () => {
    const result = spawnSync(process.execPath, [SCRIPT], {
      input: JSON.stringify({
        tool_name: "Bash",
        tool_input: { command: "rm -rf /" },
        cwd: path.join(REPO, "packages/web"),
        agent_type: "fresh-eyes-reviewer",
      }),
      encoding: "utf8",
      cwd: path.join(REPO, "packages/web"),
      env: { ...process.env, CLAUDE_PROJECT_DIR: REPO },
      timeout: CHILD_TIMEOUT_MS,
    });
    expect(result.status).toBe(2);
  });

  it("lets a call through when the input cannot be read, with a warning", () => {
    const result = hook(undefined, "not json");
    expect(result.status).toBe(0);
    expect(result.stderr).toMatch(/could not read/i);
  });
});

describe("readInput", () => {
  it("joins every chunk of standard input as UTF-8", async () => {
    async function* chunks() {
      yield Buffer.from('{"tool_name":');
      yield Buffer.from('"Bash"}');
    }

    expect(await readInput(chunks())).toBe('{"tool_name":"Bash"}');
  });

  it("returns empty input when reading the stream fails", async () => {
    async function* chunks() {
      yield Buffer.from("partial");
      throw new Error("read failed");
    }

    expect(await readInput(chunks())).toBe("");
  });
});

describe("the hook entry point", () => {
  const reviewer = (command: string, extra: Record<string, unknown> = {}) =>
    JSON.stringify({
      agent_type: "fresh-eyes-reviewer",
      tool_name: "Bash",
      tool_input: { command },
      cwd: LINUX.root,
      ...extra,
    });
  const env = { CLAUDE_PROJECT_DIR: LINUX.root };

  it.each([
    ["malformed JSON", "{not json"],
    ["empty input", ""],
    ["truncated JSON", reviewer("ls").slice(0, 20)],
    ["JSON null", "null"],
    ["a JSON array", "[]"],
    ["a JSON string", '"x"'],
    ["a JSON number", "5"],
    [
      "an agent_type that is not text",
      JSON.stringify({
        agent_type: 5,
        tool_name: "Bash",
        tool_input: { command: "rm x" },
      }),
    ],
    [
      "the main session",
      JSON.stringify({
        tool_name: "Bash",
        tool_input: { command: "git push" },
        cwd: LINUX.root,
      }),
    ],
    [
      "the implementer",
      JSON.stringify({
        agent_type: "implementer",
        tool_name: "Bash",
        tool_input: { command: "git commit -m x" },
        cwd: LINUX.root,
      }),
    ],
  ])("never blocks on %s", (_name, raw) => {
    expect(runHook(raw, env).code).toBe(0);
  });

  it("warns when the input cannot be read, so the call is not blocked silently", () => {
    expect(runHook("{not json", env).message).toMatch(/could not read/i);
  });

  it("reads input that starts with a byte order mark", () => {
    expect(runHook(`\uFEFF${reviewer("git push")}`, env).code).toBe(2);
  });

  it("refuses a reviewer's empty call without failing, and checks an edit with no working directory", () => {
    const missing = JSON.stringify({
      agent_type: "fresh-eyes-reviewer",
      tool_name: "Bash",
      tool_input: null,
    });
    const empty = runHook(missing, env);
    expect(empty.code).toBe(2);
    expect(empty.message).toMatch(/the command is empty/);
    expect(empty.message).not.toMatch(/could not decide/);
    const editCall = JSON.stringify({
      agent_type: "fresh-eyes-reviewer",
      tool_name: "Edit",
      tool_input: { file_path: "/x" },
    });
    expect(runHook(editCall, env).code).toBe(2);
  });

  it("blocks a reviewer's call when the guard itself fails", () => {
    const result = runHook(
      reviewer("ls", {
        tool_name: "Write",
        tool_input: { file_path: `${LINUX.root}/.claude/worktrees/a/b` },
      }),
      env,
      {
        realpath: () => {
          throw new Error("boom");
        },
      },
    );
    expect(result.code).toBe(2);
    expect(result.message).toMatch(/could not decide/i);
  });

  it("lets another caller through when the guard itself fails", () => {
    const raw = JSON.stringify({
      tool_name: "Write",
      tool_input: { file_path: "/x" },
      cwd: LINUX.root,
    });
    const result = runHook(raw, env, {
      realpath: () => {
        throw new Error("boom");
      },
    });
    expect(result.code).toBe(0);
  });
});

/** The committed command: a path from the project folder, so it runs from any folder. */
const HOOK_COMMAND = 'node "$CLAUDE_PROJECT_DIR/scripts/agents/guardHook.mjs"';

describe("the committed hook configuration", () => {
  const settings = JSON.parse(
    readFileSync(path.join(REPO, ".claude/settings.json"), "utf8"),
  ) as {
    hooks?: {
      PreToolUse?: {
        matcher: string;
        hooks: { type: string; command: string }[];
      }[];
    };
  };

  it("runs the guard before every tool that can write", () => {
    const entry = settings.hooks?.PreToolUse?.find((candidate) =>
      candidate.hooks.some((h) => h.command === HOOK_COMMAND),
    );
    expect(entry).toBeDefined();
    const matched = (entry?.matcher ?? "").split("|");
    expect(matched).toEqual(
      expect.arrayContaining([
        "Edit",
        "Write",
        "MultiEdit",
        "NotebookEdit",
        "Bash",
      ]),
    );
    expect(entry?.hooks.every((h) => h.type === "command")).toBe(true);
  });

  it("names agents that exist, and every reviewer has the role text saying it is enforced", () => {
    for (const agent of READ_ONLY_AGENTS as string[]) {
      const text = readFileSync(
        path.join(REPO, ".claude/agents", `${agent}.md`),
        "utf8",
      );
      expect(text, agent).toMatch(/guardWrites|hook/);
    }
  });
});

/**
 * The two commands that reach the network, `git fetch` and `gh api`. The
 * refused probes include every form the older shell rules refused, so removing
 * them loosened neither.
 */
describe("git fetch and gh api", () => {
  const CONTENTS = "'repos/MapCairn/mapcairn/contents/README.md?ref=abc123'";
  const PROBES: [string, boolean][] = [
    ["git fetch origin", true],
    ["git fetch upstream", true],
    ["git fetch -q origin", true],
    ["git fetch --quiet origin", true],
    ["git fetch --no-tags origin", true],
    ["git fetch origin pull/12/head", true],
    ["git fetch upstream pull/12/head", true],
    ["git fetch origin main", true],
    ["git fetch origin feature/x-1", true],
    [`gh api ${CONTENTS}`, true],
    ["git fetch", false],
    ["git fetch origin pull/0/head", false],
    ["git fetch origin pull/12/merge", false],
    ["git fetch origin pull/12/head extra", false],
    ["git fetch git@example.test:a/b.git pull/12/head", false],
    ["git fetch https://example.test/a.git", false],
    ["git fetch evil", false],
    ["git fetch origin ..main", false],
    ["git fetch origin +main", false],
    ["git fetch origin main:main", false],
    ["git fetch origin +main:refs/heads/x", false],
    ["git fetch origin refs/heads/x:refs/tags/y", false],
    ["git fetch origin +pull/1/head", false],
    ["git fetch --prune origin", false],
    ["git fetch -p origin", false],
    ["git fetch --tags origin", false],
    ["git fetch -t origin", false],
    ["git fetch -f origin", false],
    ["git fetch --force origin", false],
    ["git fetch -u origin", false],
    ["git fetch -pt origin", false],
    ["git fetch -P origin", false],
    ["git fetch --update-head-ok origin", false],
    ["git fetch --set-upstream origin", false],
    ["git fetch --refmap=x origin", false],
    ["git fetch --multiple origin upstream", false],
    ["git fetch --upload-pack=x origin", false],
    ["git fetch --receive-pack=x origin", false],
    ["git fetch --depth 1 origin", false],
    ["git fetch --depth=1 origin", false],
    ["git fetch --all", false],
    ["git fetch --prune-tags origin", false],
    ["git fetch --recurse-submodules origin", false],
    ["git fetch --refetch origin", false],
    ["git fetch --upload-pack x origin", false],
    ["git fetch -- origin", false],
    ["git fetch origin --", false],
    ["git fetch --unshallow", false],
    ["git fetch origin --prune", false],
    ["git fetch origin pull/12/head --force", false],
    ["gh api 'repos/MapCairn/mapcairn/contents/../x?ref=main'", false],
    ["gh api repos/MapCairn/mapcairn/pulls/12", false],
    ["gh api repos/MapCairn/mapcairn/issues", false],
    ["gh api -X GET repos/MapCairn/mapcairn/pulls/12", false],
    ["gh api -X POST repos/MapCairn/mapcairn/issues/3/comments", false],
    ["gh api -XPOST repos/a/b/issues", false],
    ["gh api --method=PATCH repos/x/y/issues/3", false],
    ["gh api repos/x/y/issues/3/comments -f body=x", false],
    ["gh api repos/x/y/issues/3/comments -F body=x", false],
    ["gh api repos/x/y/issues/3/comments --input body.json", false],
    ["gh api repos/x/y/issues/3/comments --raw-field a=b", false],
    ["gh api graphql", false],
    ["gh api /graphql", false],
    ["gh api graphql -f query=x", false],
    ["gh api -X GET graphql -f query=x", false],
    ["gh api -X GET -X POST repos/a/b/issues/1/comments -f body=x", false],
    ["gh api -H 'X-HTTP-Method-Override: DELETE' repos/a/b", false],
    ["gh api --header=X-HTTP-Method-Override:PUT repos/a/b", false],
    ["gh api --paginate repos/MapCairn/mapcairn/pulls", false],
    ["gh api --jq .x repos/MapCairn/mapcairn/pulls/12", false],
    ["gh api", false],
    ["gh api user", false],
    ["gh api -i repos/MapCairn/mapcairn/pulls/12", false],
    ["gh api repos/MapCairn/mapcairn/actions/runs/1/rerun", false],
  ];

  it.each(PROBES)(
    "the allowlist and the guard agree on %s",
    (command, allowed) => {
      const here = resolvePath(LINUX.root, null, "linux");
      const project = projectOf(LINUX.root, LINUX.root, "linux");
      const listed = checkAllowlist(command, "fresh-eyes-reviewer", {
        cwd: show(here),
        context: {
          platform: "linux",
          realpath: (p: string) => p,
          tempDirs: ["/tmp"],
          readText: () => undefined,
          zone: {
            root: project.root,
            segments: [...project.segments, ...ZONE],
          },
        },
      });
      expect(listed === undefined, `allowlist: ${listed}`).toBe(allowed);
      expect(bash(command).allow).toBe(allowed);
    },
  );
});

describe("input that is made to be slow", () => {
  const w = ".claude/worktrees/review-12";
  const root = LINUX.root;
  const FAST_MS = 1000;

  it.each([
    ["a megabyte of words", `git log ${"a ".repeat(500000)}`],
    ["100 thousand quotes", `git log ${'"'.repeat(200001)}`],
    [
      "100 thousand parentheses",
      `${"(".repeat(100000)}rm x${")".repeat(100000)}`,
    ],
    ["a path of slashes", `git log -- ${"/".repeat(60000)}a`],
    ["thousands of words just under the limit", `git log ${"a ".repeat(999)}`],
  ])("refuses %s quickly", (_name, command) => {
    const start = performance.now();
    expect(bash(command).allow).toBe(false);
    expect(performance.now() - start).toBeLessThan(FAST_MS);
  });

  it("refuses a file path with thousands of segments or a huge length", () => {
    const start = performance.now();
    expect(edit(`${root}/${w}/${"a/".repeat(5000)}f`).allow).toBe(false);
    expect(edit(`${root}/${w}/${"a".repeat(1_000_000)}`).allow).toBe(false);
    expect(performance.now() - start).toBeLessThan(FAST_MS);
  });

  it("refuses a short path with more segments than any real one", () => {
    expect(edit(`${root}/${w}/${"a/".repeat(300)}f`).allow).toBe(false);
  });

  it("allows a long but ordinary path", () => {
    expect(edit(`${root}/${w}/${"dir/".repeat(20)}file.ts`).allow).toBe(true);
  });
});
describe("Windows forms a review found", () => {
  const cwd = `${worktree(WINDOWS, "x")}`;
  it.each([
    ["an extended UNC path", "\\\\?\\UNC\\server\\share\\evil.txt"],
    ["a device path", "\\\\.\\pipe\\x"],
    ["a drive-relative path", "D:foo.txt"],
    ["a drive-relative dot-dot", "C:..\\..\\..\\AGENTS.md"],
    ["a short 8.3 name", "C:\\Users\\dev\\MAPCAI~1\\AGENTS.md"],
    [
      "a trailing dot on the folder",
      "C:\\Users\\dev\\mapcairn\\.claude\\worktrees.\\x\\a",
    ],
  ])("blocks %s from inside a worktree", (_name, file) => {
    expect(edit(file, { place: WINDOWS, cwd }).allow).toBe(false);
  });

  it("still allows a mixed-case path inside the worktree", () => {
    expect(
      edit("c:/USERS/dev/MapCairn/.Claude/Worktrees/x/a", {
        place: WINDOWS,
        cwd,
      }).allow,
    ).toBe(true);
  });
});
describe("the session scratchpad", () => {
  const pad = "/tmp/claude-1000/-home-dev-mapcairn/0123-abc/scratchpad";
  const macPad =
    "/private/tmp/claude-501/-Users-dev-mapcairn/0123-abc/scratchpad";
  const w = ".claude/worktrees/review-12";

  it.each([`${pad}/probe.mjs`, `${pad}/a/b.txt`, `${pad}/a/../b.txt`])(
    "lets a reviewer write %s",
    (file) => {
      expect(edit(file).allow).toBe(true);
      expect(call("Write", { file_path: file }).allow).toBe(true);
    },
  );

  it("works with the macOS temporary folder", () => {
    const options = { place: MAC, tempDirs: ["/private/tmp"] };
    expect(edit(`${macPad}/probe.mjs`, options).allow).toBe(true);
    expect(edit(`${macPad}/../x`, options).allow).toBe(false);
  });

  it.each([
    ["the scratchpad itself", pad],
    ["a folder beside it", `${pad}/../other/x`],
    ["a dot-dot out of it", `${pad}/../x`],
    ["a dot-dot to the temporary folder", `${pad}/../../../../x`],
    [
      "a dot-dot to the project",
      `${pad}/../../../../../home/dev/mapcairn/AGENTS.md`,
    ],
    [
      "another folder of the session",
      "/tmp/claude-1000/-home-dev-mapcairn/0123-abc/other/x",
    ],
    ["a folder named like it", `${pad}-old/x`],
    ["no claude folder", "/tmp/scratchpad/x"],
    ["a claude folder without a number", "/tmp/claude/p/s/scratchpad/x"],
    [
      "a claude folder that is not under the temporary folder",
      "/tmp/x/claude-1000/p/s/scratchpad/f",
    ],
    [
      "another temporary-looking folder",
      "/var/other/claude-1000/p/s/scratchpad/f",
    ],
    ["a git folder inside it", `${pad}/repo/.git/config`],
  ])("blocks %s", (_name, file) => {
    expect(edit(file).allow).toBe(false);
  });

  it("leaves Windows blocked, because its scratchpad folder was not verified", () => {
    const file =
      "C:\\Users\\dev\\AppData\\Local\\Temp\\claude-1000\\p\\s\\scratchpad\\f";
    expect(
      edit(file, {
        place: WINDOWS,
        tempDirs: ["C:\\Users\\dev\\AppData\\Local\\Temp"],
      }).allow,
    ).toBe(false);
  });

  it("follows a symbolic link out of the scratchpad", () => {
    const link = `${pad}/link`;
    const realpath = (p: string) =>
      p.startsWith(link) ? p.replace(link, "/etc") : p;
    expect(edit(`${link}/hosts`, { realpath }).allow).toBe(false);
    expect(edit(`${pad}/plain`, { realpath }).allow).toBe(true);
  });

  it("does not let a reviewer write a git folder in a worktree either", () => {
    expect(edit(`${LINUX.root}/${w}/.git`).allow).toBe(false);
    expect(edit(`${LINUX.root}/${w}/sub/.git/config`).allow).toBe(false);
    expect(edit(`${LINUX.root}/${w}/.gitignore`).allow).toBe(true);
    expect(edit(`${LINUX.root}/${w}/.github/x.yml`).allow).toBe(true);
  });

  it("matches the scratchpad's claude folder exactly", () => {
    const exact = "/tmp/claude-1000/p/s/scratchpad";
    expect(edit(`${exact}/f`).allow).toBe(true);
    expect(edit("/tmp/claude-abc/p/s/scratchpad/f").allow).toBe(false);
    expect(edit("/tmp/claude-/p/s/scratchpad/f").allow).toBe(false);
    expect(edit("/tmp/claude-1000x/p/s/scratchpad/f").allow).toBe(false);
    expect(edit("/tmp/xclaude-1000/p/s/scratchpad/f").allow).toBe(false);
  });
});
