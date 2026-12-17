// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The one policy for the two commands a read-only reviewer may run that reach
 * the network: `git fetch` and `gh api`. The allowlist (`guardAllowlist.mjs`)
 * and the older shell rules (`guardGit.mjs`, `guardGh.mjs`) both call these
 * functions, so there is one rule to change and the two layers cannot
 * disagree about what is legal.
 */

/** The options `git fetch` may have: none that prune, tag, force or run a program. */
export const FETCH_FLAGS = ["-q", "--quiet", "--no-tags"];

/** The remotes `git fetch` may read from: never a URL. */
const FETCH_REMOTES = ["origin", "upstream"];

/** A pull request's head, which is how a reviewer gets the code to read. */
const PULL_HEAD = /^pull\/[1-9][0-9]{0,6}\/head$/;

/** A plain branch name: no `:` (a destination), no leading `+` (a forced update). */
const PLAIN_BRANCH = /^[A-Za-z0-9][A-Za-z0-9_./-]*$/;

/** What a refused `git fetch` is told. */
const FETCH_RULE =
  "git fetch takes origin or upstream and at most a pull/<n>/head or a plain branch name, with only -q, --quiet or --no-tags";

/**
 * `git fetch` from `origin` or `upstream`, of a pull request head or a plain
 * branch name: never a URL, a `:` refspec or a forced one.
 *
 * @param {string[]} operands The words that are not options.
 * @returns {string | undefined}
 */
export function checkFetchOperands(operands) {
  const [remote, refspec, ...rest] = operands;
  const remoteOk = FETCH_REMOTES.includes(remote ?? "");
  const refspecOk =
    refspec === undefined ||
    (refspec.startsWith("pull/")
      ? PULL_HEAD.test(refspec)
      : PLAIN_BRANCH.test(refspec));
  return remoteOk && refspecOk && rest.length === 0 && !refspec?.includes("..")
    ? undefined
    : FETCH_RULE;
}

/**
 * `git fetch` read from its raw words, for the rules that do not parse
 * options: an option that is not in `FETCH_FLAGS` is refused.
 *
 * @param {string[]} args The words after `fetch`.
 * @returns {string | undefined}
 */
export function checkFetchArgs(args) {
  const options = args.filter((arg) => arg.startsWith("-"));
  return options.every((option) => FETCH_FLAGS.includes(option))
    ? checkFetchOperands(args.filter((arg) => !arg.startsWith("-")))
    : FETCH_RULE;
}

/** The one `gh api` read the reviewers use: a file at a commit. */
const CONTENTS =
  /^repos\/MapCairn\/mapcairn\/contents\/[A-Za-z0-9_./-]+\?ref=[A-Za-z0-9_./-]+$/;

/** What a refused `gh api` is told. */
const API_RULE =
  "gh api is allowed only as gh api 'repos/MapCairn/mapcairn/contents/<path>?ref=<sha>', with no options";

/**
 * Names why an option makes a `gh api` call a write, so the refusal says more
 * than the one allowed form.
 *
 * @param {string[]} args
 * @returns {string | undefined}
 */
function apiWriteReason(args) {
  const at = args.findIndex((arg) => /^(?:-X|--method)(?:=|$)|^-X./.test(arg));
  if (at !== -1) {
    const arg = args[at] ?? "";
    const inline = /^--method=(.+)$|^-X(.+)$/.exec(arg);
    const method = inline?.[1] ?? inline?.[2] ?? args[at + 1] ?? "";
    return `gh api with the method ${method.toUpperCase()} can write to GitHub`;
  }
  return args.some((arg) =>
    /^(?:-[fF]|--field|--raw-field|--input)(?:=|$)|^-[fF]./.test(arg),
  )
    ? "gh api with a field or input sends a POST, which writes to GitHub"
    : undefined;
}

/**
 * `gh api` with a contents path and nothing else, so it stays a GET.
 *
 * @param {string[]} args The words after `api`.
 * @returns {string | undefined}
 */
export function checkApiArgs(args) {
  const [endpoint, ...rest] = args;
  const path = (endpoint ?? "").split("?")[0] ?? "";
  const plain =
    rest.length === 0 &&
    CONTENTS.test(endpoint ?? "") &&
    !path.split("/").includes("..");
  if (plain) {
    return undefined;
  }
  const why = apiWriteReason(args);
  return why === undefined ? API_RULE : `${why}; ${API_RULE}`;
}
