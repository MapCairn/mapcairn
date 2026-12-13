// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Waits for the required checks of one pull request, so an agent whose tool
 * refuses a foreground `sleep` has an allowed way to wait for CI.
 *
 *   node scripts/agents/waitForChecks.mjs <pull request number> [--timeout <seconds>]
 *
 * It polls `gh pr checks <number> --repo MapCairn/mapcairn --required --json
 * name,bucket` once a minute, prints one line for each poll, and ends with a
 * line that is `pass`, `fail` or `pending` (the checks had not finished when the
 * timeout ran out). Only that one read-only call is made: nothing is written,
 * re-run or approved, and no output of gh is printed, so a token cannot reach
 * the log. A failed or cancelled check ends the wait at once.
 *
 * Run it in the background and read its output when it finishes. A required
 * check that has not started yet counts as pending, so run it once the first
 * checks are listed or accept that it waits for them.
 *
 * Exit 0 when every required check passed, 1 when one failed, 2 for bad
 * arguments or when gh cannot be read, 3 when the timeout ran out first.
 */
import { spawnSync } from "node:child_process";
import { isEntryPoint } from "../entryPoint.mjs";

/** The repository the checks are read from. */
const REPO = "MapCairn/mapcairn";
/** Seconds between two polls. */
export const INTERVAL_SECONDS = 60;
/** Seconds to wait when `--timeout` is not given. */
export const DEFAULT_TIMEOUT_SECONDS = 1800;
/** The longest `--timeout` that is accepted, in seconds. */
export const MAX_TIMEOUT_SECONDS = 7200;
const MS_PER_SECOND = 1000;
const GH_CALL_TIMEOUT_MS = 60_000;
const MAX_BUFFER_BYTES = 16 * 1024 * 1024;

const EXIT_PASS = 0;
const EXIT_FAIL = 1;
const EXIT_USAGE = 2;
const EXIT_TIMEOUT = 3;

const USAGE =
  "usage: node scripts/agents/waitForChecks.mjs <pull request number> [--timeout <seconds>]";

/**
 * @typedef {object} Check
 * @property {string} name
 * @property {string} bucket One of `pass`, `fail`, `pending`, `skipping`, `cancel`.
 */

/**
 * @typedef {object} Answer
 * @property {number | null} status The exit code of gh, or null if it did not run.
 * @property {string} stdout
 * @property {string} [stderr]
 */

/**
 * @typedef {object} Dependencies
 * @property {(args: string[]) => Answer} [run] Runs gh with these arguments.
 * @property {() => number} [now] The time in milliseconds.
 * @property {(ms: number) => Promise<void>} [sleep] Waits.
 * @property {(line: string) => void} [log] Receives a status line.
 * @property {(line: string) => void} [error] Receives a usage or gh error.
 */

/**
 * The pull request number and timeout from the command line, or undefined for
 * anything else: a number with no leading zero, then at most `--timeout` and a
 * whole number of seconds from 1 to `MAX_TIMEOUT_SECONDS` as a separate word.
 *
 * @param {string[]} args
 * @returns {{ number: number, timeoutSeconds: number } | undefined}
 */
export function parseArguments(args) {
  const [number, flag, seconds, ...rest] = args;
  if (number === undefined || !/^[1-9][0-9]{0,6}$/.test(number)) {
    return undefined;
  }
  if (flag === undefined) {
    return { number: Number(number), timeoutSeconds: DEFAULT_TIMEOUT_SECONDS };
  }
  const valid =
    flag === "--timeout" &&
    rest.length === 0 &&
    seconds !== undefined &&
    /^[1-9][0-9]{0,6}$/.test(seconds) &&
    Number(seconds) <= MAX_TIMEOUT_SECONDS;
  return valid
    ? { number: Number(number), timeoutSeconds: Number(seconds) }
    : undefined;
}

/**
 * Whether the checks have passed, failed or are still running. No check at all
 * is pending, because none has started. A failed or cancelled check decides it
 * before the rest finish.
 *
 * @param {Check[]} checks
 * @returns {{ result: "pass" | "fail" | "pending", passed: number, pending: number, failed: number }}
 */
export function summarise(checks) {
  const count = (/** @type {string[]} */ buckets) =>
    checks.filter((check) => buckets.includes(check.bucket)).length;
  const passed = count(["pass", "skipping"]);
  const pending = count(["pending"]);
  const failed = count(["fail", "cancel"]);
  if (failed > 0) {
    return { result: "fail", passed, pending, failed };
  }
  const done = checks.length > 0 && pending === 0;
  return { result: done ? "pass" : "pending", passed, pending, failed };
}

/**
 * Runs `gh` for real.
 *
 * @param {string[]} args
 * @returns {Answer}
 */
function runGh(args) {
  const { status, stdout, stderr } = spawnSync("gh", args, {
    encoding: "utf8",
    timeout: GH_CALL_TIMEOUT_MS,
    maxBuffer: MAX_BUFFER_BYTES,
  });
  return { status, stdout: stdout ?? "", stderr: stderr ?? "" };
}

/**
 * Reads the required checks of a pull request: one `gh pr checks` call with
 * fixed arguments. gh exits 8 while a check is pending and 1 after a failure
 * but still prints the list, so the list decides; a pull request with no
 * required check reported yet is an empty list. Any other failure throws with
 * the exit code only, never gh's output.
 *
 * @param {number} number
 * @param {(args: string[]) => Answer} [run]
 * @returns {Check[]}
 */
export function readChecks(number, run = runGh) {
  const {
    status,
    stdout,
    stderr = "",
  } = run([
    "pr",
    "checks",
    String(number),
    "--repo",
    REPO,
    "--required",
    "--json",
    "name,bucket",
  ]);
  if (status === null) {
    throw new Error("gh pr checks did not run");
  }
  if (stdout.trim() === "" && /no (required )?checks reported/.test(stderr)) {
    return [];
  }
  if (stdout.trim() === "") {
    throw new Error(`gh pr checks failed with exit code ${status}`);
  }
  let list;
  try {
    list = JSON.parse(stdout);
  } catch {
    list = undefined;
  }
  if (!Array.isArray(list)) {
    throw new Error("gh pr checks gave output that is not a list");
  }
  return list;
}

/**
 * Polls until the checks pass or fail, or the timeout would pass before the
 * next poll.
 *
 * @param {number} number
 * @param {number} timeoutSeconds
 * @param {Dependencies} [dependencies]
 * @returns {Promise<number>} The exit code.
 */
export async function wait(number, timeoutSeconds, dependencies = {}) {
  const {
    run = runGh,
    now = Date.now,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    log = console.log,
  } = dependencies;
  const started = now();
  for (;;) {
    const { result, passed, pending, failed } = summarise(
      readChecks(number, run),
    );
    log(`#${number}: ${passed} passed, ${pending} pending, ${failed} failed`);
    if (result === "pass") {
      log("pass");
      return EXIT_PASS;
    }
    if (result === "fail") {
      log("fail");
      return EXIT_FAIL;
    }
    const elapsed = (now() - started) / MS_PER_SECOND;
    if (elapsed + INTERVAL_SECONDS > timeoutSeconds) {
      log(`pending: timed out after ${Math.round(elapsed)} seconds`);
      return EXIT_TIMEOUT;
    }
    await sleep(INTERVAL_SECONDS * MS_PER_SECOND);
  }
}

/**
 * Parses the arguments and waits.
 *
 * @param {string[]} args
 * @param {Dependencies} [dependencies]
 * @returns {Promise<number>} The exit code.
 */
export async function main(args, dependencies = {}) {
  const { error = console.error } = dependencies;
  const request = parseArguments(args);
  if (request === undefined) {
    error(USAGE);
    return EXIT_USAGE;
  }
  try {
    return await wait(request.number, request.timeoutSeconds, dependencies);
  } catch (cause) {
    error(cause instanceof Error ? cause.message : String(cause));
    return EXIT_USAGE;
  }
}

if (isEntryPoint(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
