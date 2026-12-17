// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The entry of the write guard, a Claude Code `PreToolUse` hook:
 *
 *   node scripts/agents/guardHook.mjs        (reads the hook input on stdin)
 *
 * `.claude/settings.json` runs it before every Edit, Write, MultiEdit,
 * NotebookEdit and Bash call. It imports only `guardAgents.mjs`, which imports
 * nothing, and loads the decision code (`guardWrites.mjs`, with the allowlist
 * and the path rules) only for a call by one of the read-only reviewers. That
 * is what lets it fail closed: if the decision code cannot be loaded, the call
 * by a reviewer is blocked (exit code 2) with the reason, instead of the hook
 * crashing, which Claude Code reports as a hook error and then lets the call
 * go ahead. A call by the main session or another agent, and input that cannot
 * be read, still pass with no check (the latter with a warning). See
 * `guardWrites.mjs` for what is decided and "Keeping reviewers read-only" in
 * `docs/guides/working-with-agents.md`.
 */
import { isEntryPoint } from "../entryPoint.mjs";
import {
  isReviewerCall,
  parseHookInput,
  UNREADABLE_MESSAGE,
} from "./guardAgents.mjs";

/**
 * @typedef {{ code: 0 | 2, message?: string }} HookResult
 */

/**
 * Loads the decision code.
 *
 * @returns {Promise<{ runHook: (raw: string, env?: { CLAUDE_PROJECT_DIR?: string }) => HookResult }>}
 */
function loadDecisions() {
  return import("./guardWrites.mjs");
}

/**
 * Runs the hook on its input text.
 *
 * @param {string} raw The text on standard input.
 * @param {{ CLAUDE_PROJECT_DIR?: string }} [env]
 * @param {typeof loadDecisions} [load]
 * @returns {Promise<HookResult>}
 */
export async function runHookSafely(raw, env = {}, load = loadDecisions) {
  /** @type {unknown} */
  let input;
  try {
    input = parseHookInput(raw);
  } catch {
    return { code: 0, message: UNREADABLE_MESSAGE };
  }
  if (!isReviewerCall(input)) {
    return { code: 0 };
  }
  try {
    const { runHook } = await load();
    return runHook(raw, env);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return {
      code: 2,
      message: `guardWrites could not load its decision code (${why}), so it blocked this call by ${input.agent_type}. Report the change you wanted in your findings instead; the caller decides.`,
    };
  }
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
  const { code, message } = await runHookSafely(await readInput(input), env);
  if (message !== undefined) {
    errorOutput.write(`${message}\n`);
  }
  return code;
}

if (isEntryPoint(import.meta.url)) {
  process.exitCode = await main();
}
