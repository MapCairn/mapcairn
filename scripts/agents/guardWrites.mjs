// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * A Claude Code `PreToolUse` hook that keeps the read-only review agents from
 * writing to the repository or changing shared state.
 *
 *   node scripts/agents/guardWrites.mjs        (reads the hook input on stdin)
 *
 * `.claude/settings.json` runs it before every Edit, Write, MultiEdit,
 * NotebookEdit and Bash call. The hook input names the calling subagent in
 * `agent_type` (Claude Code adds it only inside a subagent, or in a session
 * started with `--agent`), so the guard acts on the agents in
 * `READ_ONLY_AGENTS` and lets everyone else through: the main session and the
 * `implementer` are never blocked. A blocked call exits with code 2 and the
 * reason on standard error, which Claude Code shows to the agent.
 *
 * A reviewer may write a file only inside a worktree under
 * `.claude/worktrees/<name>/` of the project (the detached worktree it makes
 * for its own experiments) or inside the session scratchpad (a `scratchpad`
 * folder below `claude-<digits>` in the temporary folder), never in a `.git`
 * folder. The scratchpad is not allowed on Windows, where its place is not
 * known. `guardPaths.mjs` reads paths in the forms of macOS,
 * Linux and Windows (backslashes, drive letters, Git Bash `/c/` paths, `\\?\`
 * prefixes, `.` and `..`, case-insensitive file systems, symbolic links).
 *
 * To keep the call cheap for everyone else, this script imports only
 * `guardAgents.mjs` (which imports nothing) and loads `guardDecide.mjs`, with
 * the allowlist and the path rules, once the input names a guarded agent or
 * cannot be read. The main session and other agents pay for node's start only.
 *
 * A Bash command must first be on the default-deny allowlist in
 * `guardAllowlist.mjs`: plain words with no shell syntax, matching one of the
 * listed commands and its options. A command that is on it is then read by the
 * older shell rules in `guardCommands.mjs`, which can only add a refusal.
 *
 * It is a tripwire, not a sandbox. The allowed commands run with the agent's
 * own permissions, `git fetch` and `gh` reach the network, and the guard sees
 * the command's text, not what a program does (Vitest, for `test-reviewer`,
 * runs whatever the worktree's tests do). Tools other than Claude Code do not
 * run it. A fault in the guard never blocks the main session or another
 * agent: input it cannot read exits 0 with a warning, and only a failure while
 * deciding on a reviewer's own call blocks it. If the script is missing or
 * times out, Claude Code reports a hook error and lets the call go ahead,
 * which the script cannot change. See "Keeping reviewers read-only" in
 * `docs/guides/working-with-agents.md`.
 */
import { isEntryPoint } from "../entryPoint.mjs";
import { isReviewerCall, parseHookInput } from "./guardAgents.mjs";

/**
 * @typedef {{ code: 0 | 2, message?: string }} HookResult
 */

/**
 * Loads the decision code. A separate function so a test can see when, and
 * whether, it is loaded.
 *
 * @returns {Promise<{ runHook: (raw: string, env?: { CLAUDE_PROJECT_DIR?: string }) => HookResult }>}
 */
function loadDecisions() {
  return import("./guardDecide.mjs");
}

/**
 * Runs the hook on its input text, loading the decision code only when the
 * call is by a guarded agent or the input cannot be read (which `runHook`
 * reports with a warning). Every other call is let through at once.
 *
 * @param {string} raw The text on standard input.
 * @param {{ CLAUDE_PROJECT_DIR?: string }} [env]
 * @param {typeof loadDecisions} [load]
 * @returns {Promise<HookResult>}
 */
export async function runHookLazily(raw, env = {}, load = loadDecisions) {
  try {
    if (!isReviewerCall(parseHookInput(raw))) {
      return { code: 0 };
    }
  } catch {
    // Unreadable input is reported by runHook, which gives the warning.
  }
  const { runHook } = await load();
  return runHook(raw, env);
}

/**
 * Reads the hook input from standard input.
 *
 * @param {AsyncIterable<Buffer>} [input] The standard-input stream.
 * @returns {Promise<string>} The complete input, or empty text after a read failure.
 */
export async function readInput(input = process.stdin) {
  const chunks = [];
  try {
    for await (const chunk of input) {
      chunks.push(chunk);
    }
  } catch {
    return "";
  }
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * Runs the hook on standard input and writes any message to standard error.
 *
 * @param {AsyncIterable<Buffer>} [input]
 * @param {{ write: (text: string) => unknown }} [errorOutput]
 * @param {{ CLAUDE_PROJECT_DIR?: string }} [env]
 * @returns {Promise<0 | 2>} The exit code.
 */
export async function main(
  input = process.stdin,
  errorOutput = process.stderr,
  env = process.env,
) {
  const { code, message } = await runHookLazily(await readInput(input), env);
  if (message !== undefined) {
    errorOutput.write(`${message}\n`);
  }
  return code;
}

if (isEntryPoint(import.meta.url)) {
  process.exitCode = await main();
}
