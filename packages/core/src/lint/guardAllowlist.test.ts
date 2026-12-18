// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ALLOWLIST_FILE,
  lex,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/agents/guardAllowlist.mjs";
import {
  decide,
  READ_ONLY_AGENTS,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/agents/guardWrites.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

const ROOT = "/home/dev/mapcairn";
const WORKTREE = `${ROOT}/.claude/worktrees/review-12`;
const SHA = "1a2b3c4d5e6f";
const REPO_OPTION = "--repo MapCairn/mapcairn";

interface Decision {
  allow: boolean;
  reason?: string;
}

/**
 * The `.git` files on the fake disk: the registered worktree `review-12`, and
 * folders that only look like one.
 */
const GIT_FILES: Record<string, string> = {
  [`${WORKTREE}/.git`]: `gitdir: ${ROOT}/.git/worktrees/review-12\n`,
  [`${ROOT}/.claude/worktrees/relative/.git`]:
    "gitdir: ../../../.git/worktrees/relative\n",
  [`${ROOT}/.claude/worktrees/elsewhere/.git`]:
    "gitdir: /tmp/x/.git/worktrees/elsewhere\n",
  [`${ROOT}/.claude/worktrees/sibling/.git`]:
    "gitdir: /home/dev/othercairn/.git/worktrees/sibling\n",
  [`${ROOT}/.claude/worktrees/deeper/.git`]: `gitdir: ${ROOT}/.git/worktrees/a/b\n`,
  [`${ROOT}/.claude/worktrees/junk/.git`]: "not a gitfile\n",
};

function readText(file: string): string | undefined {
  return GIT_FILES[file];
}

function bash(
  command: string,
  agent = "fresh-eyes-reviewer",
  cwd = ROOT,
): Decision {
  return decide(
    {
      tool_name: "Bash",
      tool_input: { command },
      cwd,
      agent_type: agent,
    },
    {
      projectDir: ROOT,
      platform: "linux",
      realpath: (p: string) => p,
      tempDirs: ["/tmp"],
      readText,
    },
  );
}

const OTHER_REVIEWERS = (READ_ONLY_AGENTS as string[]).filter(
  (agent) => agent !== "test-reviewer",
);

/** Commands every guarded reviewer may run, from the project folder. */
const FOR_EVERY_REVIEWER = [
  "git cat-file -t abc123",
  "git cat-file -s HEAD",
  "git cat-file -e abc123",
  "git cat-file -p HEAD:README.md",
  `gh pr view 12 ${REPO_OPTION}`,
  `gh pr view 12 ${REPO_OPTION} --comments --json title,body,files`,
  `gh pr view 12 -R MapCairn/mapcairn`,
  `gh pr diff 12 ${REPO_OPTION}`,
  `gh pr diff 12 ${REPO_OPTION} --name-only`,
  `gh pr diff 12 ${REPO_OPTION} --patch --color=never`,
  `gh pr diff 12 ${REPO_OPTION} --exclude 'docs/**'`,
  `gh pr checks 12 ${REPO_OPTION}`,
  `gh pr checks 12 ${REPO_OPTION} --required --json name,state`,
  `gh issue view 561 ${REPO_OPTION}`,
  `gh issue view 561 ${REPO_OPTION} --comments`,
  `gh api 'repos/MapCairn/mapcairn/contents/AGENTS.md?ref=${SHA}'`,
  `gh api 'repos/MapCairn/mapcairn/contents/packages/core/src/index.ts?ref=${SHA}'`,
  `git show ${SHA}:packages/core/src/index.ts`,
  "git show FETCH_HEAD:AGENTS.md",
  "git show --stat HEAD",
  "git show 'HEAD~1:AGENTS.md'",
  "git show --format=%H%n%s --no-patch HEAD",
  "git log --oneline -n 20 origin/main..HEAD",
  "git log -5 --format=%h%x20%s -- scripts/agents",
  'git log "origin/main" --since=2026-11-01 --author=dev',
  "git diff --stat origin/main...HEAD",
  `git diff -U0 origin/main ${SHA} -- docs/guides/working-with-agents.md`,
  "git diff --name-only origin/main",
  "git diff --word-diff 'HEAD~1'",
  "git diff --word-diff=porcelain origin/main...HEAD",
  "git show --word-diff=plain HEAD",
  "git log -p --word-diff=color -n 1",
  "git tag -l",
  "git tag --list 'v0.*'",
  "git tag -l --sort=-creatordate",
  "git tag -l --sort=creatordate",
  "git tag -l --sort=refname",
  "git tag -l --sort=-version:refname",
  "git tag --list --sort=taggerdate",
  "git tag --list --sort=-committerdate",
  "git tag --list --contains HEAD",
  "git tag -l --points-at HEAD",
  "git tag -n --list 'v1*'",
  "git fetch origin pull/12/head",
  "git fetch upstream main",
  "git fetch --quiet origin",
  "git rev-parse FETCH_HEAD",
  "git rev-parse --show-toplevel",
  `git merge-base origin/main ${SHA}`,
  "git status --short",
  "git status -sb",
  "git ls-files scripts/agents",
  "git grep -n guardWrites",
  "git grep -E 'guard(Writes|Paths)' origin/main -- scripts",
  "git grep -nE -e 'a|b' HEAD",
  "git grep -nilw -e guardWrites -- scripts docs",
  "git grep --line-number --no-color -F 'node -e' origin/main -- scripts",
  "git grep --count -I -h guardWrites HEAD",
  "git grep -e foo -A 2 -B2 -C3 HEAD -- scripts",
  "git grep -c -e foo",
  "git grep -e-x HEAD",
  "git grep x -- -x",
  "git ls-tree HEAD",
  `git ls-tree -r --name-only ${SHA}`,
  "git ls-tree -l --long -d -t origin/main -- scripts docs",
  "git ls-tree -rl HEAD:scripts/agents",
  "git blame -L 10,20 scripts/agents/guardWrites.mjs",
  "git worktree list",
  "grep -rn 'write guard' docs",
  "grep -rn --include='*.md' -e guardWrites docs AGENTS.md",
  "rg -n --hidden guardWrites scripts",
  "rg -n -g '*.mjs' -e 'node -e' scripts",
  "node scripts/agents/thread.mjs issue 561",
  "node scripts/agents/thread.mjs pr 12",
  `node scripts/agents/docs-refs.mjs --ref ${SHA} docs/guides/working-with-agents.md AGENTS.md`,
  "node scripts/agents/docs-refs.mjs --ref FETCH_HEAD README.md",
  "node scripts/agents/port.mjs 5173",
  "node ./scripts/agents/thread.mjs issue 561",
  `node ${ROOT}/scripts/agents/thread.mjs pr 12`,
  "  git status  ",
];

/** Commands only `test-reviewer` may run, with the folder they run in. */
const FOR_TEST_REVIEWER: [string, string][] = [
  [`git worktree add --detach .claude/worktrees/review-12 ${SHA}`, ROOT],
  [`git worktree add --detach ${WORKTREE} ${SHA}`, ROOT],
  ["git worktree remove .claude/worktrees/review-12", ROOT],
  [`cd ${WORKTREE} && pnpm install --frozen-lockfile --ignore-scripts`, ROOT],
  [
    "cd ./.claude/worktrees/review-12 && pnpm install --frozen-lockfile --ignore-scripts",
    ROOT,
  ],
  ["pnpm install --frozen-lockfile --ignore-scripts", WORKTREE],
  [`cd ${WORKTREE}/packages/core && pnpm exec vitest run src/a.test.ts`, ROOT],
  [
    `cd ${WORKTREE}/packages/core && pnpm exec vitest run --coverage --coverage.include=src/a.ts --coverage.reporter=text`,
    ROOT,
  ],
  ["pnpm exec vitest run src/a.test.ts", `${WORKTREE}/packages/core`],
  [
    `cd ${WORKTREE} && git restore --source=${SHA} -- packages/core/src/a.ts`,
    ROOT,
  ],
  [`cd ${WORKTREE} && git restore -- packages/core/src/a.ts`, ROOT],
  [`cd ${WORKTREE} && git status`, ROOT],
  [`cd ${WORKTREE} && git diff --stat`, ROOT],
  [`cd ${WORKTREE}/examples/embed && pnpm exec vitest run`, ROOT],
  [`cd ${WORKTREE}/sites/docs && pnpm exec vitest run`, ROOT],
  ["git restore -- packages/core/src/a.ts", WORKTREE],
  ["cd ./packages/core && pnpm exec vitest run src/a.test.ts", WORKTREE],
];

describe("the reviewer allowlist", () => {
  it.each(FOR_EVERY_REVIEWER)("lets every reviewer run %s", (command) => {
    for (const agent of READ_ONLY_AGENTS as string[]) {
      expect(bash(command, agent), `${agent}: ${command}`).toEqual({
        allow: true,
      });
    }
  });

  it.each(FOR_TEST_REVIEWER)(
    "lets test-reviewer run %s, and no other reviewer",
    (command, cwd) => {
      expect(bash(command, "test-reviewer", cwd)).toEqual({ allow: true });
      for (const agent of OTHER_REVIEWERS) {
        expect(bash(command, agent, cwd).allow, agent).toBe(false);
      }
    },
  );

  it.each([
    "git tag x",
    "git tag -a x",
    "git tag -d x",
    "git tag --delete x",
    "git tag -f x",
    "git tag -l --format='%(refname)'",
    "git tag -l --sort=authordate",
    "git tag -l --sort=objectname",
    "git tag -l --sort=refname,creatordate",
    "git grep -P x",
    "git grep -f patterns x",
    "git diff --word-diff-regex=x",
  ])("refuses %s, naming the allowlist", (command) => {
    const decision = bash(command);
    expect(decision.allow).toBe(false);
    expect(decision.reason).toContain(ALLOWLIST_FILE);
  });

  it("never blocks an agent the guard does not cover", () => {
    for (const agent of ["implementer", "ui-verifier"]) {
      expect(bash("echo hi | tee x; node -e 1", agent).allow).toBe(true);
    }
  });

  it("says how to ask for a command that is not on the list", () => {
    const { allow, reason } = bash("echo hi");
    expect(allow).toBe(false);
    expect(reason).toContain(ALLOWLIST_FILE);
    expect(reason).toContain("the maintainer decides");
    expect(reason).toContain("Deviations");
  });
});

describe("git cat-file, and gh --jq which stays refused", () => {
  it.each([
    "git cat-file",
    "git cat-file -p",
    "git cat-file HEAD",
    "git cat-file abc123",
    "git cat-file -tp HEAD",
    "git cat-file -p HEAD:-x",
    "git cat-file -p --batch",
    "git cat-file --batch",
    "git cat-file --batch-check",
    "git cat-file --textconv HEAD:a.ts",
    "git cat-file --filters HEAD:a.ts",
    "git cat-file --follow-symlinks -p HEAD",
    "git cat-file -t abc123 def456",
    "git cat-file blob HEAD",
    "git cat-file -p HEAD@{1}",
    "git cat-file -p --allow-unknown-type HEAD",
    `gh pr diff 12 ${REPO_OPTION} --jq .x`,
    `gh pr view 12 ${REPO_OPTION} --template x`,
  ])("still refuses %s", (command) => {
    expect(bash(command).allow).toBe(false);
  });

  it.each([
    `gh pr view 12 ${REPO_OPTION} --json title --jq .title`,
    `gh pr view 12 ${REPO_OPTION} --json title -q .title`,
    `gh issue view 3 ${REPO_OPTION} --json body --jq env.NAME`,
    `gh pr checks 12 ${REPO_OPTION} --json state --jq .state`,
  ])("keeps --jq refused, and says why and what to use: %s", (command) => {
    const { allow, reason } = bash(command);
    expect(allow).toBe(false);
    expect(reason).toContain("jq can read environment variables");
    expect(reason).not.toContain("token");
    expect(reason).toContain("--json");
  });
});

describe("what a refusal says about forms that stay refused", () => {
  it("sends text with a backslash or ! in quotes to the Grep tool", () => {
    for (const command of [
      'git grep -n "a!b" -- docs',
      'git grep -n "a\\b" -- docs',
    ]) {
      const { allow, reason } = bash(command);
      expect(allow, command).toBe(false);
      expect(reason, command).toContain("Grep tool");
    }
  });

  it("shows the exact form of the thread script", () => {
    const { allow, reason } = bash("node scripts/agents/thread.mjs 1780");
    expect(allow).toBe(false);
    expect(reason).toContain("node scripts/agents/thread.mjs pr 1780");
    expect(reason).toContain("issue 1780");
  });
});

describe("what a refusal tells the reviewer to do", () => {
  it.each([
    "cat README.md",
    "head -n 5 README.md",
    "tail README.md",
    "ls packages",
    "find . -name x",
    "sed -n 1,5p README.md",
  ])("sends %s to the Read, Glob and Grep tools", (command) => {
    const { allow, reason } = bash(command);
    expect(allow).toBe(false);
    expect(reason).toContain("Read tool");
    expect(reason).toContain("Glob");
    expect(reason).toContain("Grep");
    expect(reason).toMatch(/do not reword or split/i);
  });

  it.each([
    "git log | head",
    "git status; git log",
    "git log > out.txt",
    "git status && git log",
    "git log $(pwd)",
  ])(
    "sends %s to the file tools and says to report it, not split it",
    (command) => {
      const { allow, reason } = bash(command);
      expect(allow).toBe(false);
      expect(reason).toContain("Read tool");
      expect(reason).toContain("Deviations");
      expect(reason).toMatch(/do not reword or split/i);
      expect(reason).not.toMatch(/own call/);
    },
  );

  it("points an option that is not allowed to the allowed forms", () => {
    const { allow, reason } = bash("git log --bogus");
    expect(allow).toBe(false);
    expect(reason).toContain("Commands that work under the guard");
    expect(reason).toContain("git log");
  });

  it("keeps the request-and-do-not-reword step for a command that is not listed", () => {
    const { reason } = bash("git push");
    expect(reason).toContain("Deviations");
    expect(reason).toMatch(/do not reword or split/i);
  });

  it("leaves the write-scope sentence out of a command refusal", () => {
    for (const command of ["cat README.md", "git push", "git log | head"]) {
      expect(bash(command).reason, command).not.toMatch(/may write only/);
    }
  });

  it("still names the write scope when a file write is refused", () => {
    const decision = decide(
      {
        tool_name: "Write",
        tool_input: { file_path: "/etc/passwd" },
        cwd: "/Users/dev/mapcairn",
        agent_type: "lean-reviewer",
      },
      { projectDir: "/Users/dev/mapcairn", platform: "darwin" },
    );
    expect(decision.reason).toMatch(/may write only/);
  });
});

/** Refused for every reviewer, test-reviewer included. */
const REFUSED: [string, string[]][] = [
  [
    "shell syntax",
    [
      "",
      "   ",
      "git status; rm -rf /",
      "git log | head",
      "git log & rm x",
      "git status && git log",
      "git log || true",
      "git log > out.txt",
      "git log >> out.txt",
      "git log < x",
      "git log 2>&1",
      "cat <<EOF\nx\nEOF",
      "git log\nrm x",
      "git log \\\nx",
      "git log\tHEAD",
      "git log\rHEAD",
      "git log $(rm x)",
      "git log `rm x`",
      "git log ${X}",
      "git log $X",
      "(git log)",
      "{ git log; }",
      "git log ~/x",
      "git log ~",
      "git log HEAD~1",
      "git log *",
      "git log x?",
      "git log [ab]",
      "git log {a,b}",
      "git log ^HEAD",
      "git log # comment",
      "git log !1",
      "=git status",
      "git log =ls",
      "git log 'a''b'",
      "git log ''",
      'git log ""',
      "git log 'unclosed",
      'git log "unclosed',
      'git log "a$b"',
      'git log "a`id`"',
      'git log "a\\b"',
      'git log "a!b"',
      "git log $'a'",
      'git log $"a"',
      "git log ’x’",
      "git log x y",
      // Each of these passes grep's own checks, so only the strict reading refuses it.
      'grep -rn "$HOME" docs',
      'grep -rn "a`id`b" docs',
      "grep -rn '' docs",
      'grep -rn "" docs',
      "grep -rn x =ls",
      "grep -rn 'a''b' docs",
      "grep -rn x docs~",
      "grep -rn x 'docs'\"\"",
    ],
  ],
  [
    "bypasses found in the reviews of #558",
    [
      "echo `echo \\'`; rm -rf x",
      "ls *(e:'rm x':)",
      "ls *(e:rm:)",
      "echo ${(e)x}",
      "node -e 'require(1)'",
      "make -f - x",
      "declare -n r=GH_TOKEN",
      "local -n r=GH_TOKEN",
      "typeset -n r=GH_TOKEN",
      "read GH_TOKEN",
      "printf -v GH_TOKEN x",
      "mapfile GH_TOKEN",
      "getopts a GH_TOKEN",
      "for GH_TOKEN in x; do git log; done",
      "let 'a[$(id)]'",
      "(( a[$(id)] ))",
      "[[ a -eq b ]]",
      "trap 'rm x' EXIT",
      "alias git=rm",
      "hash -p /bin/rm git",
      "enable -f x y",
      'cat "1"<<EOF\nx\nEOF',
      "cat '1'<<'EOF'\nx\nEOF",
      "git log 1<<EOF\nx\nEOF",
    ],
  ],
  [
    "interpreters and wrappers",
    [
      "node -e 1",
      "node -p 1",
      "node --eval 1",
      "node --print 1",
      "node --require ./x scripts/agents/thread.mjs issue 1",
      "node --import ./x scripts/agents/thread.mjs issue 1",
      "node -r ./x scripts/agents/thread.mjs issue 1",
      "node --env-file=x scripts/agents/thread.mjs issue 1",
      "node scripts/agents/sync.mjs",
      "node /home/dev/other/scripts/agents/thread.mjs issue 1",
      "node .claude/worktrees/review-12/scripts/agents/thread.mjs issue 1",
      "node scripts/agents/thread.mjs issue 1 extra",
      "node scripts/agents/thread.mjs issue abc",
      "node scripts/agents/thread.mjs issue 0",
      "node scripts/agents/thread.mjs repo 1",
      "node scripts/agents/thread.mjs",
      "node scripts/agents/port.mjs",
      "node scripts/agents/port.mjs x",
      // A poller that runs up to two hours is not for a read-only reviewer: it uses one-shot `gh pr checks`.
      "node scripts/agents/waitForChecks.mjs 12",
      "node scripts/agents/waitForChecks.mjs 12 --timeout 600",
      "node --import ./x scripts/agents/waitForChecks.mjs 12",
      "node /home/dev/other/scripts/agents/waitForChecks.mjs 12",
      "node .claude/worktrees/review-12/scripts/agents/waitForChecks.mjs 12",
      "node scripts/agents/scratchDir.mjs review",
      "node scripts/agents/docs-refs.mjs --ref --output=x a.md",
      "node scripts/agents/docs-refs.mjs --ref HEAD",
      "node scripts/agents/docs-refs.mjs --ref HEAD a.ts",
      "node scripts/agents/docs-refs.mjs --ref HEAD -x.md",
      "node",
      "make",
      "make -f x",
      "sh -c 'git log'",
      "bash -c 'git log'",
      "zsh -c 'git log'",
      "sh x.sh",
      "env git log",
      "env",
      "xargs rm",
      "find . -exec rm x",
      "find . -name x",
      "python3 -c 1",
      "perl -e 1",
      "eval git log",
      "source x",
      "exec git log",
      "command git log",
      "time git log",
      "timeout 5 git log",
      "nohup git log",
      "sudo git log",
      "echo hi",
      "cat AGENTS.md",
      "ls",
      "rm -rf x",
      "npx vitest run",
      "bunx vitest run",
      "bun x vitest run",
      "pnpm run lint",
      "bun test",
      "pnpm run lint",
      "npm exec vitest",
      "curl https://example.com",
    ],
  ],
  [
    "leading assignments and risky variables",
    [
      `GH_PAGER=x gh pr view 12 ${REPO_OPTION}`,
      `GH_TOKEN= gh pr view 12 ${REPO_OPTION}`,
      `BROWSER=x gh pr view 12 ${REPO_OPTION} --web`,
      "GIT_PAGER=x git log",
      "PAGER=x git log",
      "GIT_EXTERNAL_DIFF=x git diff",
      "NODE_OPTIONS=--require=x node scripts/agents/port.mjs 1",
      "X=1 git log",
      "export GH_PAGER=x",
      "unset GH_TOKEN",
    ],
  ],
  [
    "git",
    [
      "git",
      "git -c core.pager=x log",
      "git -c core.fsmonitor=x status",
      "git --config-env=core.pager=X log",
      "git --git-dir=x log",
      "git --work-tree=x status",
      "git --exec-path=x log",
      "git -p log",
      "git --paginate log",
      "git -C .claude/worktrees/review-12 status",
      "git config core.pager x",
      "git config --get user.email",
      "git log --output=/tmp/x",
      "git show --output=x HEAD",
      "git diff --output=x",
      "git diff --ext-diff",
      "git log -p --ext-diff",
      "git diff --textconv",
      "git show --textconv HEAD:x",
      "git log -O x",
      "git grep -O x",
      "git grep --open-files-in-pager x",
      "git log --exec=x",
      "git push",
      "git push origin HEAD",
      "git commit -m x",
      "git add .",
      "git stash",
      "git checkout x",
      "git checkout -- x",
      "git switch x",
      "git reset --hard",
      "git branch x",
      "git tag x",
      "git tag x HEAD",
      "git tag -a x",
      "git tag -a x -m y",
      "git tag -d x",
      "git tag --delete x",
      "git tag -f x",
      "git tag -s x",
      "git tag -m x",
      "git tag --list -d x",
      "git tag -l x -m y",
      "git tag -l --sort",
      "git tag --contains",
      "git tag -l --format='%(refname)'",
      "git tag -l --sort=authordate",
      "git tag -l --sort=objectname",
      "git tag -l --sort=-taggername",
      "git tag -l --sort=refname,creatordate",
      "git tag -l --sort=--refname",
      "git tag -l --sort=-",
      "git tag -l --sort='%(refname)'",
      "git tag --edit x",
      "git diff --word-diff-regex=x",
      "git diff --word-diff=x HEAD",
      "git diff --word-diff=color,x HEAD",
      "git remote add x y",
      "git pull",
      "git merge x",
      "git fetch origin main:main",
      "git fetch origin +pull/1/head",
      "git fetch origin pull/1/head:refs/heads/main",
      "git fetch --upload-pack=x origin",
      "git fetch https://example.com/x",
      "git fetch evil",
      "git fetch origin --prune",
      "git fetch origin --tags",
      "git fetch origin pull/x/head",
      "git fetch origin a b",
      "git show -x",
      "git log -n x",
      "git log --format",
      "git diff -U x",
      "git rev-parse --git-path x",
      "git rev-parse --local-env-vars",
      "git blame -L x scripts/a.mjs",
      "git worktree add .claude/worktrees/review-12",
      "git worktree prune",
      "git restore x",
      "git restore --source=HEAD -- x",
      "git clean -fd",
      "git apply x.patch",
      "git am x",
      "git hook run x",
      "git difftool",
      "git mergetool",
      "git help log",
      "git log --pretty=format:%H --no-walk --output x",
    ],
  ],
  [
    "gh",
    [
      "gh",
      "gh pr view 12",
      "gh pr view 12 --repo other/repo",
      "gh pr view 12 --repo MapCairn/mapcairn2",
      `gh pr view 12 ${REPO_OPTION} --web`,
      `gh pr view 12 ${REPO_OPTION} --jq .title`,
      `gh pr view 12 ${REPO_OPTION} --json title -q .title`,
      `gh pr checks 12 ${REPO_OPTION} --json state --jq .state`,
      `gh issue view 12 ${REPO_OPTION} --json state --jq .state`,
      `gh pr view 12 ${REPO_OPTION} --json title --jq env.GH_TOKEN`,
      `gh pr view 12 ${REPO_OPTION} --template x`,
      `gh pr view 12 ${REPO_OPTION} --json 'title body'`,
      `gh pr view abc ${REPO_OPTION}`,
      `gh pr view 12 13 ${REPO_OPTION}`,
      `gh pr view ${REPO_OPTION}`,
      `gh pr checks 12 ${REPO_OPTION} --watch`,
      `gh pr diff 12 ${REPO_OPTION} --web`,
      `gh pr diff 12 ${REPO_OPTION} --color=x`,
      `gh pr comment 12 ${REPO_OPTION} --body x`,
      `gh pr review 12 ${REPO_OPTION} --approve`,
      `gh pr merge 12 ${REPO_OPTION}`,
      `gh pr checkout 12 ${REPO_OPTION}`,
      `gh pr list ${REPO_OPTION}`,
      `gh issue edit 12 ${REPO_OPTION} --add-label x`,
      `gh issue comment 12 ${REPO_OPTION} --body x`,
      `gh issue view 12 ${REPO_OPTION} --web`,
      "gh api -X POST repos/MapCairn/mapcairn/issues",
      "gh api --method POST repos/MapCairn/mapcairn/issues",
      "gh api repos/MapCairn/mapcairn/issues -f title=x",
      "gh api 'repos/MapCairn/mapcairn/contents/x?ref=1' -F a=b",
      "gh api 'repos/MapCairn/mapcairn/contents/x?ref=1' --input x",
      "gh api 'repos/MapCairn/mapcairn/contents/x?ref=1' --jq x",
      "gh api 'repos/MapCairn/mapcairn/contents/x?ref=1' --hostname x",
      "gh api graphql",
      "gh api user",
      "gh api repos/other/repo/contents/x",
      "gh api 'repos/MapCairn/mapcairn/contents/../../x?ref=1'",
      "gh api 'repos/MapCairn/mapcairn/contents/x?ref=1&a=b'",
      "gh api repos/MapCairn/mapcairn/contents/x",
      "gh auth token",
      "gh auth status",
      "gh alias set x y",
      "gh extension install x",
      "gh run rerun 1",
      "gh workflow run x",
      "gh repo view",
      "gh config set pager x",
    ],
  ],
  [
    "git grep and git ls-tree",
    [
      "git grep",
      "git grep -O x",
      "git grep -Ocat x",
      "git grep -nO x",
      "git grep --open-files-in-pager x",
      "git grep --open-files-in-pager=cat x",
      "git grep --open-files x",
      "git grep --no-index x",
      "git grep --no-index -e x -- /etc",
      "git grep --recurse-submodules x",
      "git grep --threads=2 x",
      "git grep --threads 2 x",
      "git grep -f patterns.txt x",
      "git grep -fpatterns.txt x",
      "git grep --file=patterns.txt x",
      "git grep --textconv x",
      "git grep --no-textconv x",
      "git grep --ext-grep x",
      "git grep -P x",
      "git grep --perl-regexp x",
      "git grep --and -e x",
      "git grep --count=2 x",
      "git grep --line x",
      "git grep -A x y",
      "git grep -A -1 y",
      "git grep -e",
      "git grep -e -x",
      "git grep x -x",
      "git grep x --no-index",
      "git grep x HEAD -O",
      "git grep x HEAD --open-files-in-pager=cat",
      "git grep -z x",
      "git grep --untracked x",
      "git grep --no-exclude-standard x",
      "git grep --cached x",
      "git grep --exclude-standard x",
      "git grep -v x",
      "git grep -o x",
      "git grep -a x",
      "git grep -H x",
      "git grep -r x",
      "git grep -p x",
      "git grep -W x",
      "git grep -q x",
      "git grep -nv x",
      "git grep -nq x",
      "git grep x 'HEAD@{1}'",
      "git grep -n",
      "git grep -A 2",
      "git ls-tree 'HEAD@{1}'",
      "git ls-tree",
      "git ls-tree -z HEAD",
      "git ls-tree --full-tree HEAD",
      "git ls-tree --abbrev=4 HEAD",
      "git ls-tree --format=%H HEAD",
      "git ls-tree --name-status HEAD",
      "git ls-tree --name HEAD",
      "git ls-tree HEAD scripts",
      "git ls-tree HEAD HEAD",
      "git ls-tree -x HEAD",
      "git ls-tree --output=x HEAD",
      "git ls-tree -- HEAD",
      "git ls-tree HEAD -x",
      "git ls-tree HEAD@{1}",
      "git ls-tree -r -- scripts",
      "git ls-tree HEAD: --x",
    ],
  ],
  [
    "grep and rg",
    [
      "grep x",
      "grep -r x",
      "grep -f x y",
      "grep --devices=read x y",
      "grep -P x y",
      "rg x",
      "rg --pre cat x .",
      "rg --pre=cat x .",
      "rg --pre-glob '*' x .",
      "rg -z x .",
      "rg --search-zip x .",
      "rg --hostname-bin=x y .",
      "rg --hostname-bin x y .",
      "rg --ignore-file x y .",
      "rg -nz x .",
    ],
  ],
];

describe("what the allowlist refuses", () => {
  for (const [kind, commands] of REFUSED) {
    it.each(commands)(`refuses ${kind}: %j`, (command) => {
      for (const agent of READ_ONLY_AGENTS as string[]) {
        expect(bash(command, agent).allow, agent).toBe(false);
      }
    });
  }

  it.each([
    ["git grep x '('", "does not take ( as an operand"],
    ["git grep x ')'", "does not take ) as an operand"],
    ["git grep -e x '('", "does not take ( as an operand"],
    ["git grep x 'HEAD@{1}'", "does not take HEAD@{1} as an operand"],
    ["git grep --no-index -e x -- /etc", "--no-index is not on the list"],
    ["git ls-tree 'HEAD@{1}'", "does not take HEAD@{1} as an operand"],
    ["git ls-tree HEAD: --x", "--x is not on the list"],
  ])("refuses %s for the stated reason", (command, reason) => {
    expect(bash(command).reason).toContain(reason);
  });

  it.each([
    "git diff -- /etc/hosts /dev/null",
    "git diff /etc/hosts /dev/null",
    "git diff -- ../../x ../../y",
    "git diff HEAD -- ../outside",
    "git diff -- 'C:/Windows/win.ini' x",
    "git diff -- '..\\x' y",
  ])(
    "refuses a git diff that names a path outside the repository: %s",
    (command) => {
      for (const agent of READ_ONLY_AGENTS as string[]) {
        expect(bash(command, agent).allow, agent).toBe(false);
      }
    },
  );

  it.each([
    ["the cd form for another reviewer", `cd ${WORKTREE} && git status`],
    ["vitest for another reviewer", "pnpm exec vitest run x"],
  ])("refuses %s", (_name, command) => {
    for (const agent of OTHER_REVIEWERS) {
      expect(bash(command, agent, WORKTREE).allow, agent).toBe(false);
    }
  });

  it.each([
    ["vitest outside a worktree", "pnpm exec vitest run x", ROOT],
    ["vitest through bunx", "bunx vitest run x", WORKTREE],
    ["another bun script", "pnpm run lint", WORKTREE],
    ["vitest with a config", "pnpm exec vitest run --config x", WORKTREE],
    ["vitest with a root", "pnpm exec vitest run --root /x", WORKTREE],
    ["vitest without run", "pnpm exec vitest", WORKTREE],
    [
      "npm ci outside a worktree",
      "pnpm install --frozen-lockfile --ignore-scripts",
      ROOT,
    ],
    ["pnpm install with scripts", "pnpm install --frozen-lockfile", WORKTREE],
    ["pnpm install with a name", "pnpm add x --ignore-scripts", WORKTREE],
    [
      "pnpm install --cwd",
      "pnpm install --frozen-lockfile --ignore-scripts --cwd /x",
      WORKTREE,
    ],
    ["npm ci", "npm ci --ignore-scripts", WORKTREE],
    ["cd outside a worktree", `cd ${ROOT} && git status`, ROOT],
    [
      "cd into the worktrees folder",
      `cd ${ROOT}/.claude/worktrees && git status`,
      ROOT,
    ],
    ["cd with a variable", "cd $HOME && git status", ROOT],
    ["cd with no command", `cd ${WORKTREE}`, ROOT],
    ["cd with an option", `cd -P ${WORKTREE} && git status`, ROOT],
    ["two cd forms", `cd ${WORKTREE} && cd x && git status`, ROOT],
    ["git restore outside a worktree", "git restore -- x", ROOT],
    [
      "git restore of a path outside the worktree",
      `cd ${WORKTREE} && git restore -- ${ROOT}/AGENTS.md`,
      ROOT,
    ],
    [
      "git restore of a parent path",
      `cd ${WORKTREE} && git restore -- ../../../AGENTS.md`,
      ROOT,
    ],
    [
      "a worktree outside .claude/worktrees",
      `git worktree add --detach /tmp/x ${SHA}`,
      ROOT,
    ],
    [
      "a worktree that is the worktrees folder",
      `git worktree add --detach .claude/worktrees ${SHA}`,
      ROOT,
    ],
    [
      "a worktree below another worktree",
      `git worktree add --detach .claude/worktrees/a/b ${SHA}`,
      ROOT,
    ],
    [
      "a worktree with a branch",
      `git worktree add --detach -b x .claude/worktrees/x ${SHA}`,
      ROOT,
    ],
    [
      "a worktree removed by force",
      "git worktree remove --force .claude/worktrees/x",
      ROOT,
    ],
    [
      "a worktree added from inside a worktree",
      `git worktree add --detach .claude/worktrees/x ${SHA}`,
      WORKTREE,
    ],
    [
      "a project script run from a worktree",
      "node scripts/agents/thread.mjs pr 12",
      WORKTREE,
    ],
  ])("refuses %s for test-reviewer", (_name, command, cwd) => {
    expect(bash(command, "test-reviewer", cwd).allow).toBe(false);
  });

  describe("a folder under .claude/worktrees that is not a registered worktree", () => {
    const folders = [
      ["a plain folder a reviewer wrote", "plain"],
      ["a gitfile that points outside the project", "elsewhere"],
      ["a gitfile that points at another project's records", "sibling"],
      ["a gitfile that points below a worktree record", "deeper"],
      ["a .git that is not a gitfile", "junk"],
    ];
    it.each(folders)("refuses the cd form in %s", (_name, folder) => {
      const tree = `${ROOT}/.claude/worktrees/${folder}`;
      for (const command of [
        `cd ${tree} && git status`,
        `cd ${tree} && git restore -- a.ts`,
        `cd ${tree} && pnpm install --frozen-lockfile --ignore-scripts`,
        `cd ${tree}/packages/core && pnpm exec vitest run src/a.test.ts`,
      ]) {
        expect(bash(command, "test-reviewer").allow, command).toBe(false);
      }
    });

    it.each(folders)(
      "refuses worktree commands run from %s",
      (_name, folder) => {
        const tree = `${ROOT}/.claude/worktrees/${folder}`;
        for (const command of [
          "git restore -- a.ts",
          "pnpm install --frozen-lockfile --ignore-scripts",
          "pnpm exec vitest run src/a.test.ts",
        ]) {
          expect(bash(command, "test-reviewer", tree).allow, command).toBe(
            false,
          );
        }
      },
    );

    it("reads the .git file on disk when no reader is given", () => {
      const root = realpathSync.native(
        mkdtempSync(path.join(tmpdir(), "guard-")),
      );
      try {
        const zone = path.join(root, ".claude", "worktrees");
        mkdirSync(path.join(zone, "real"), { recursive: true });
        mkdirSync(path.join(zone, "cloned", ".git"), { recursive: true });
        writeFileSync(
          path.join(zone, "real", ".git"),
          `gitdir: ${path.join(root, ".git", "worktrees", "real")}\n`,
        );
        const run = (folder: string) =>
          decide(
            {
              tool_name: "Bash",
              tool_input: {
                command: "pnpm install --frozen-lockfile --ignore-scripts",
              },
              cwd: path.join(zone, folder),
              agent_type: "test-reviewer",
            },
            { projectDir: root },
          ).allow;
        expect(run("real")).toBe(true);
        expect(run("cloned")).toBe(false);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });

    it("accepts a gitfile with a relative gitdir into the project's records", () => {
      const tree = `${ROOT}/.claude/worktrees/relative`;
      expect(bash(`cd ${tree} && git status`, "test-reviewer").allow).toBe(
        true,
      );
    });
  });

  it.each([
    `git restore --source=${SHA} -- :/scripts/agents/guardAllowlist.mjs`,
    "git restore -- ':(top)AGENTS.md'",
    "git restore :/AGENTS.md",
    "git restore -- ':!x'",
  ])("refuses pathspec magic in git restore: %s", (rest) => {
    expect(bash(`cd ${WORKTREE} && ${rest}`, "test-reviewer").allow).toBe(
      false,
    );
  });

  it.each([
    "git show --pretty --textconv HEAD:x",
    "git log --format --output=x",
    "git log --pretty --ext-diff",
    "git diff -U --ext-diff",
    "git diff --unified --textconv",
    "git diff --unified 3",
    "git log -U 3",
    "git log -n --output=x",
    "git log --author --output=x",
    "grep -e -x docs",
    `gh pr view 12 ${REPO_OPTION} --json --web`,
    "rg -g --pre=cat x .",
  ])("refuses an option whose value is another option: %s", (command) => {
    expect(bash(command).allow).toBe(false);
  });

  it.each([
    "git log --pretty=oneline",
    "git diff --unified=3",
    "git diff -U3",
    "git log -n 5 --author dev",
  ])("still takes %s", (command) => {
    expect(bash(command)).toEqual({ allow: true });
  });

  it("refuses a command that is too long", () => {
    expect(bash(`git log ${"a".repeat(5000)}`).allow).toBe(false);
  });

  it("refuses a project script when the working folder is not known", () => {
    expect(
      bash("node scripts/agents/port.mjs 1", "lean-reviewer", "").allow,
    ).toBe(false);
  });

  it("runs the project's own copy of a script from a worktree, never the worktree's", () => {
    for (const agent of READ_ONLY_AGENTS as string[]) {
      const own = `node ${ROOT}/scripts/agents/thread.mjs pr 12`;
      expect(bash(own, agent, WORKTREE), agent).toEqual({ allow: true });
      const theirs = `node ${WORKTREE}/scripts/agents/thread.mjs pr 12`;
      expect(bash(theirs, agent, WORKTREE).allow, agent).toBe(false);
      const relative = "node scripts/agents/thread.mjs pr 12";
      expect(bash(relative, agent, WORKTREE).allow, agent).toBe(false);
    }
  });
});

describe("the strict reading of a command", () => {
  it("joins quoted and plain parts of one word, and keeps && apart", () => {
    expect(lex(`cd 'a b' && grep -e "x y" --include='*.md' docs`)).toEqual({
      lexemes: [
        { word: "cd" },
        { word: "a b" },
        { op: "&&" },
        { word: "grep" },
        { word: "-e" },
        { word: "x y" },
        { word: "--include=*.md" },
        { word: "docs" },
      ],
    });
  });

  it.each([
    ["=ls", /`=`/],
    ["x ''", /empty quotes/],
    ['x ""', /empty quotes/],
    ["x 'a''b'", /side by side/],
    ['x "a$b"', /`\$` inside " quotes/],
    ['x "a`b`"', /inside " quotes/],
    ['x "a\\b"', /inside " quotes/],
    ['x "a!b"', /inside " quotes/],
    ["x 'a\nb'", /U\+000A inside ' quotes/],
    ["x 'open", /never closed/],
    ["x;y", /`;` is shell syntax/],
    ["x &&y", /`&` is shell syntax/],
    ["x\ty", /U\+0009/],
    ["x é", /U\+00E9/],
    ["x".repeat(2001), /longer than 2000/],
  ])("refuses %j", (command, reason) => {
    const result = lex(command);
    expect("reason" in result && result.reason).toMatch(reason);
  });
});

describe("the allowlist on Windows and macOS", () => {
  function on(
    platform: "win32" | "darwin",
    root: string,
    command: string,
    agent = "test-reviewer",
  ): boolean {
    return decide(
      {
        tool_name: "Bash",
        tool_input: { command },
        cwd: root,
        agent_type: agent,
      },
      {
        projectDir: root,
        platform,
        realpath: (p: string) => p,
        tempDirs: [],
        // git writes the gitdir with forward slashes, in the project's own case.
        readText: (file: string) =>
          /review-12\/\.git$/i.test(file)
            ? `gitdir: ${root.replaceAll("\\", "/")}/.git/worktrees/review-12\r\n`
            : undefined,
      },
    ).allow;
  }

  const windows = "C:\\Users\\dev\\mapcairn";
  const mac = "/Users/dev/MapCairn";

  it("takes a quoted Windows worktree path, and refuses an unquoted backslash", () => {
    const tree = `${windows}\\.claude\\worktrees\\review-12`;
    expect(
      on(
        "win32",
        windows,
        `cd '${tree}' && pnpm install --frozen-lockfile --ignore-scripts`,
      ),
    ).toBe(true);
    expect(
      on(
        "win32",
        windows,
        `cd ${tree} && pnpm install --frozen-lockfile --ignore-scripts`,
      ),
    ).toBe(false);
    expect(on("win32", windows, "node scripts/agents/port.mjs 4173")).toBe(
      true,
    );
  });

  it("matches a macOS worktree path whatever its letter case", () => {
    const tree = "/users/dev/mapcairn/.claude/worktrees/review-12";
    expect(on("darwin", mac, `cd ${tree} && git status`)).toBe(true);
    expect(on("darwin", mac, "cd /users/dev/other && git status")).toBe(false);
  });
});

/** The placeholders the agent files use, and a value that fills each. */
const PLACEHOLDERS: Record<string, string> = {
  "<n>": "12",
  "<origin-or-upstream>": "origin",
  "<sha>": SHA,
  "<head-sha>": SHA,
  "<path>": "AGENTS.md",
  "<files>": "docs/guides/working-with-agents.md",
  "<port>": "5173",
};

function fill(text: string): string {
  return text.replace(/<[a-z-]+>/g, (name) => PLACEHOLDERS[name] ?? name);
}

/**
 * A full command for each command an agent file names in a short form, run
 * from the folder the agent runs it in.
 */
const COMPLETED: Record<string, { command: string; cwd: string }> = {
  "gh pr view": { command: `gh pr view 12 ${REPO_OPTION}`, cwd: ROOT },
  "gh pr diff": { command: `gh pr diff 12 ${REPO_OPTION}`, cwd: ROOT },
  "gh pr checks": { command: `gh pr checks 12 ${REPO_OPTION}`, cwd: ROOT },
  "gh issue view": { command: `gh issue view 12 ${REPO_OPTION}`, cwd: ROOT },
  "node scripts/agents/thread.mjs": {
    command: "node scripts/agents/thread.mjs issue 12",
    cwd: ROOT,
  },
  "pnpm install --frozen-lockfile --ignore-scripts": {
    command: `cd ${WORKTREE} && pnpm install --frozen-lockfile --ignore-scripts`,
    cwd: ROOT,
  },
  "git restore": {
    command: `cd ${WORKTREE} && git restore -- src/a.ts`,
    cwd: ROOT,
  },
  "pnpm exec vitest run": {
    command: `cd ${WORKTREE} && pnpm exec vitest run src/a.test.ts`,
    cwd: ROOT,
  },
  "git worktree remove": {
    command: "git worktree remove .claude/worktrees/review-12",
    cwd: ROOT,
  },
  "git status": { command: `cd ${WORKTREE} && git status`, cwd: ROOT },
};

/**
 * The commands an agent file names outside its "Never" lines: every code span
 * that starts with a program the reviewers run.
 */
function namedCommands(agent: string): string[] {
  const text = readFileSync(
    path.join(REPO, ".claude/agents", `${agent}.md`),
    "utf8",
  );
  const body = text.split("\n---\n").slice(1).join("\n---\n");
  return body
    .split("\n")
    .filter((line) => !/^- Never\b/.test(line))
    .flatMap((line) => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? ""))
    .filter((span) => /^(git|gh|node|bun) /.test(span));
}

describe("the commands each reviewer's role text names", () => {
  it.each(READ_ONLY_AGENTS as string[])("are all allowed for %s", (agent) => {
    const named = namedCommands(agent);
    expect(named.length, agent).toBeGreaterThan(3);
    for (const span of named) {
      const full = COMPLETED[span] ?? { command: fill(span), cwd: ROOT };
      expect(bash(full.command, agent, full.cwd), `${agent}: ${span}`).toEqual({
        allow: true,
      });
    }
  });

  it("names the allowlist file in every reviewer's role text", () => {
    for (const agent of READ_ONLY_AGENTS as string[]) {
      const text = readFileSync(
        path.join(REPO, ".claude/agents", `${agent}.md`),
        "utf8",
      );
      expect(text, agent).toContain(ALLOWLIST_FILE);
    }
  });
});
