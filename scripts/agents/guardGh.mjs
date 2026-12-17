// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The rules `guardCommands.mjs` applies to a `gh` command run by a read-only
 * reviewer: it reads GitHub and never writes to it. Only the command groups a
 * reviewer needs are known (`pr`, `issue`, `run`, `repo`, `workflow`,
 * `release`, `label`, `search`, `api`, `auth status`), and in them only the
 * reading verbs. Any other word, such as a user-defined alias or an
 * extension, is refused because what it runs cannot be known.
 */
import { checkApiArgs } from "./guardRemote.mjs";

/** The command groups a reviewer may use. */
const GH_NOUNS = new Set([
  "pr",
  "issue",
  "run",
  "repo",
  "workflow",
  "release",
  "label",
  "search",
  "api",
  "auth",
]);

/** The second words that read. */
const GH_READ_VERBS = new Set(["view", "list", "diff", "checks", "status"]);

/** Options that take the next word as their value. */
const VALUE_OPTIONS = new Set(["-R", "--repo", "--hostname"]);

/**
 * Finds the command group and its verb, skipping the value of `--repo` and the
 * like, so that `gh pr --repo x merge` is read as `pr merge`.
 *
 * @param {string[]} args
 * @returns {string[]}
 */
function positionalWords(args) {
  /** @type {string[]} */
  const words = [];
  for (let index = 0; index < args.length && words.length < 2; index += 1) {
    const arg = args[index] ?? "";
    if (VALUE_OPTIONS.has(arg)) {
      index += 1;
    } else if (!arg.startsWith("-")) {
      words.push(arg);
    }
  }
  return words;
}

/**
 * Decides on a `gh` command.
 *
 * @param {string[]} args The words after `gh`.
 * @returns {string | undefined}
 */
export function checkGh(args) {
  const first = args[0] ?? "";
  if (first.startsWith("-") && !/^(--version|--help|-h)$/.test(first)) {
    return "put the gh command before its options, so it can be checked";
  }
  const [noun, verb = ""] = positionalWords(args);
  if (noun === undefined) {
    return undefined;
  }
  if (!GH_NOUNS.has(noun)) {
    return `gh ${noun} is not a command group a reviewer may use; it may be an alias or extension that writes`;
  }
  if (noun === "search") {
    return undefined;
  }
  if (noun === "api") {
    return checkApiArgs(args.slice(args.indexOf("api") + 1));
  }
  return GH_READ_VERBS.has(verb)
    ? undefined
    : `gh ${noun} ${verb} can change GitHub; a reviewer only reads (view, list, diff, checks, status)`;
}
