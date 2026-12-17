// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What the write guard hook needs to know before it decides whether to load the
 * rest of the guard: which agents it applies to, and how to read the hook
 * input. It imports nothing, so a call by the main session, which the guard
 * always lets through, costs no more than starting node.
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
