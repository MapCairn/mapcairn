// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What the hook entry (`guardHook.mjs`) needs before it loads the rest of the
 * guard: which agents the guard applies to, and how to read the hook input. It
 * imports nothing, so it cannot fail to load, which is what lets the entry
 * block a guarded agent's call when the rest of the guard will not load.
 */

/**
 * The agents the guard applies to: the reviewers, which are read-only except
 * that `test-reviewer` edits code inside a scratch worktree of its own. The
 * names are the `name` of each file in `.claude/agents`.
 */
export const READ_ONLY_AGENTS = [
  "architecture-reviewer",
  "fresh-eyes-reviewer",
  "lean-reviewer",
  "security-reviewer",
  "test-reviewer",
  "ux-reviewer",
];

/**
 * Parses the text on standard input, without a leading byte order mark.
 *
 * @param {string} raw
 * @returns {unknown}
 * @throws {SyntaxError} When the text is not JSON.
 */
export function parseHookInput(raw) {
  return JSON.parse(raw.replace(/^﻿/, ""));
}

/**
 * Whether the hook input is a call by one of the guarded agents.
 *
 * @param {unknown} input
 * @returns {input is Record<string, any>}
 */
export function isReviewerCall(input) {
  return (
    typeof input === "object" &&
    input !== null &&
    typeof (/** @type {any} */ (input).agent_type) === "string" &&
    READ_ONLY_AGENTS.includes(/** @type {any} */ (input).agent_type)
  );
}

/** What the hook says when it cannot read its input, and so did not check the call. */
export const UNREADABLE_MESSAGE =
  "guardWrites could not read the hook input, so it did not check this call.";

/**
 * Says what went wrong, for a refusal. It never throws: a thrown value can be
 * anything, including one with no prototype, a `toString` that throws or an
 * `Error` whose `message` getter throws, and a throw here would crash the hook,
 * which Claude Code reports as a hook error and then lets the call go ahead.
 *
 * @param {unknown} error
 * @returns {string}
 */
export function describeError(error) {
  try {
    return error instanceof Error ? String(error.message) : String(error);
  } catch {
    return "unknown error";
  }
}
