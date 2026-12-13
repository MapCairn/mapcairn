// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Makes a new folder for one agent's scratch files (a pull request body, a
 * comment, a saved issue body), so two agents that work at the same time
 * never write the same file. Without it, agents reuse names such as `pr.md`
 * and one overwrites the other's text.
 *
 *   node scripts/agents/scratchDir.mjs <name> [<scratchpad>]
 *
 * `<name>` is lower-case words and digits joined by single hyphens, at most 40
 * characters, and says whose work it is: `issue-1612` or `pr-1689`. The folder
 * is `<name>-<8 random hex digits>` and the path is printed. It is created with
 * one `mkdir` (mode 0700), which fails when anything is already at that path, a
 * link included, so an existing path is never followed or reused.
 *
 * With no second argument it is made in `mapcairn-agents` inside the system's
 * temporary folder. A tool that gives the session a scratchpad passes its path
 * as the second argument: it must be an absolute path to an existing folder
 * named `scratchpad`, written as its real path (a link in any part of it is
 * refused), inside a temporary folder (the system's own or the Unix `tmp`
 * folder), and the new folder is made inside it. The script writes nothing
 * else and nothing outside the folder it creates.
 *
 * Exit 0 and the path on success, 2 for bad arguments or a folder it will not
 * use.
 */
import { randomBytes } from "node:crypto";
import { lstatSync, mkdirSync, realpathSync, statSync } from "node:fs";
import { tmpdir as systemTmpdir } from "node:os";
import path from "node:path";
import { isEntryPoint } from "../entryPoint.mjs";

/** The folder in the system's temporary folder that holds every agent folder. */
const PARENT_NAME = "mapcairn-agents";
/** The name a session scratchpad has. */
const SCRATCHPAD_NAME = "scratchpad";
const MAX_NAME_LENGTH = 40;
const SUFFIX_BYTES = 4;
const DEFAULT_ATTEMPTS = 5;
const PRIVATE_MODE = 0o700;
const GROUP_OTHER_WRITE = 0o022;
const EXIT_USAGE = 2;

const USAGE =
  "usage: node scripts/agents/scratchDir.mjs <name> [<absolute path of the session scratchpad>]";

/**
 * Whether the text is a name the helper accepts: lower-case letters and digits
 * joined by single hyphens, at most 40 characters.
 *
 * @param {string} name
 * @returns {boolean}
 */
export function isScratchName(name) {
  return (
    name.length <= MAX_NAME_LENGTH && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)
  );
}

/**
 * @typedef {object} Dependencies
 * @property {() => string} [tmpdir] The system's temporary folder.
 * @property {string[]} [tempRoots] The folders a scratchpad may be inside.
 * @property {() => string} [random] Eight hex digits for the folder name.
 * @property {number} [attempts] How many names to try before giving up.
 * @property {number} [uid] The user id that must own `mapcairn-agents`.
 * @property {(line: string) => void} [log] Receives the path.
 * @property {(line: string) => void} [error] Receives a usage or other error.
 */

/**
 * `mapcairn-agents` in the temporary folder, made if missing and checked to be
 * a real folder (not a link) that belongs to the person.
 *
 * @param {string} tempFolder
 * @param {number | undefined} uid
 * @returns {string}
 */
function sharedParent(tempFolder, uid) {
  const parent = path.join(realpathSync(tempFolder), PARENT_NAME);
  try {
    mkdirSync(parent, { mode: PRIVATE_MODE });
  } catch (cause) {
    if (/** @type {NodeJS.ErrnoException} */ (cause).code !== "EEXIST") {
      throw cause;
    }
  }
  const found = lstatSync(parent);
  const own = uid === undefined || found.uid === uid;
  if (!found.isDirectory() || !own || (found.mode & GROUP_OTHER_WRITE) !== 0) {
    throw new Error(
      `${parent} is not your own folder that only you can write, so it is not used`,
    );
  }
  return parent;
}

/**
 * The session scratchpad, when it is an absolute path to an existing folder
 * named `scratchpad` inside one of the temporary folders, written as its real
 * path: a link in any part of it is refused.
 *
 * @param {string} scratchpad
 * @param {string[]} tempRoots
 * @returns {string}
 */
function checkedScratchpad(scratchpad, tempRoots) {
  const refusal = new Error(
    "the scratchpad must be an absolute path to an existing folder named scratchpad",
  );
  if (!path.isAbsolute(scratchpad)) {
    throw refusal;
  }
  let real;
  try {
    real = realpathSync(scratchpad);
    if (!statSync(real).isDirectory()) {
      throw refusal;
    }
  } catch {
    throw refusal;
  }
  if (real !== path.normalize(scratchpad).replace(/[\\/]+$/, "")) {
    throw new Error(
      "the scratchpad path must not pass through a link: give its real path",
    );
  }
  if (path.basename(real) !== SCRATCHPAD_NAME) {
    throw refusal;
  }
  const inside = tempRoots.some((root) => {
    try {
      return real.startsWith(realpathSync(root) + path.sep);
    } catch {
      return false;
    }
  });
  if (!inside) {
    throw new Error("the scratchpad must be inside the temp folder");
  }
  return real;
}

/**
 * The folders a scratchpad may be inside: the system's temporary folder and,
 * on macOS and Linux, the Unix `tmp` folders (some tools make the scratchpad
 * there whatever `TMPDIR` says, as `guardWrites.mjs` also assumes).
 *
 * @param {() => string} tmpdir
 * @returns {string[]}
 */
function defaultTempRoots(tmpdir) {
  const unix = ["/", "/private/"].map((prefix) => `${prefix}tmp`);
  return process.platform === "win32" ? [tmpdir()] : [tmpdir(), ...unix];
}

/**
 * Throws unless the path is a real folder (not a link) that the person owns.
 *
 * @param {string} folder
 * @param {number | undefined} uid
 */
function assertOwnFolder(folder, uid) {
  const found = lstatSync(folder);
  if (!found.isDirectory() || (uid !== undefined && found.uid !== uid)) {
    throw new Error(`${folder} is not a folder of your own`);
  }
}

/**
 * Makes `<name>-<random>` in the scratchpad, or in `mapcairn-agents` in the
 * temporary folder when there is no scratchpad, and returns its path.
 *
 * @param {string} name
 * @param {string | undefined} scratchpad
 * @param {Dependencies} [dependencies]
 * @returns {string}
 */
export function createScratchDir(name, scratchpad, dependencies = {}) {
  const {
    tmpdir = systemTmpdir,
    tempRoots = defaultTempRoots(tmpdir),
    random = () => randomBytes(SUFFIX_BYTES).toString("hex"),
    attempts = DEFAULT_ATTEMPTS,
    uid = process.getuid?.(),
  } = dependencies;
  if (!isScratchName(name)) {
    throw new Error(
      "the name must be lower-case words and digits joined by single hyphens, at most 40 characters",
    );
  }
  const parent =
    scratchpad === undefined
      ? sharedParent(tmpdir(), uid)
      : checkedScratchpad(scratchpad, tempRoots);
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const folder = path.join(parent, `${name}-${random()}`);
    try {
      mkdirSync(folder, { mode: PRIVATE_MODE });
      assertOwnFolder(folder, uid);
      return folder;
    } catch (cause) {
      if (/** @type {NodeJS.ErrnoException} */ (cause).code !== "EEXIST") {
        throw cause;
      }
    }
  }
  throw new Error(`could not make a new folder for ${name}`);
}

/**
 * Parses the arguments, makes the folder and prints its path.
 *
 * @param {string[]} args
 * @param {Dependencies} [dependencies]
 * @returns {number} The exit code.
 */
export function main(args, dependencies = {}) {
  const { log = console.log, error = console.error } = dependencies;
  const [name, scratchpad, ...rest] = args;
  if (name === undefined || !isScratchName(name) || rest.length > 0) {
    error(USAGE);
    return EXIT_USAGE;
  }
  try {
    log(createScratchDir(name, scratchpad, dependencies));
    return 0;
  } catch (cause) {
    error(cause instanceof Error ? cause.message : String(cause));
    return EXIT_USAGE;
  }
}

if (isEntryPoint(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
