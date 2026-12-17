// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The decision code of the write guard hook: which calls by the read-only
 * review agents are allowed. `guardWrites.mjs` is the hook script and loads
 * this module only for a call by one of those agents (see its header).
 */
import { readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import {
  isReviewerCall,
  parseHookInput,
  READ_ONLY_AGENTS,
} from "./guardAgents.mjs";
import { checkAllowlist } from "./guardAllowlist.mjs";
import { checkCommand } from "./guardCommands.mjs";
import {
  canWrite,
  projectOf,
  realpathOfExisting,
  resolvePath,
  show,
  ZONE,
} from "./guardPaths.mjs";

/** The tools that name the file they write, and the input field that holds it. */
const FILE_TOOLS = new Map([
  ["Edit", "file_path"],
  ["Write", "file_path"],
  ["MultiEdit", "file_path"],
  ["NotebookEdit", "notebook_path"],
]);

/** What a reviewer is told to do when it is blocked. */
const INSTEAD =
  "Report the change you wanted in your findings instead of making it; the caller decides, and do not reword the call.";

/**
 * @typedef {{ allow: true } | { allow: false, reason: string }} Decision
 */

/**
 * The refusal, with the agent's name and why.
 *
 * @param {string} agent
 * @param {string} what
 * @returns {Decision}
 */
function refuse(agent, what) {
  return {
    allow: false,
    reason: `${agent} is a read-only reviewer: ${what}. It may write only inside a worktree it made under .claude/worktrees/<name>/ or the session scratchpad. ${INSTEAD}`,
  };
}

/**
 * The refusal of a command. The reason already says what to do instead, and a
 * read command has no write scope to explain.
 *
 * @param {string} agent
 * @param {string} reason
 * @returns {Decision}
 */
function refuseCommand(agent, reason) {
  return {
    allow: false,
    reason: `${agent} is a read-only reviewer: ${reason}`,
  };
}

/**
 * @returns {import("./guardPaths.mjs").Platform}
 */
function thisPlatform() {
  return process.platform === "win32" || process.platform === "darwin"
    ? process.platform
    : "linux";
}

/**
 * The temporary folders that can hold a session scratchpad: the system's own,
 * and the two Unix folders that macOS and Linux use for it, since the
 * session scratchpad is made there whatever `TMPDIR` says.
 *
 * @returns {string[]}
 */
function defaultTempDirs() {
  const unix = ["/", "/private/"].map((prefix) => `${prefix}tmp`);
  return [...new Set([tmpdir(), ...unix])];
}

/** A worktree's `.git` file is one short line; anything larger is not one. */
const MAX_GIT_FILE_BYTES = 4096;

/**
 * Reads a small regular file as text, or gives nothing for a folder, a missing
 * file, a large one or one that cannot be read.
 *
 * @param {string} file
 * @returns {string | undefined}
 */
function readSmallText(file) {
  try {
    const stats = statSync(file);
    return stats.isFile() && stats.size <= MAX_GIT_FILE_BYTES
      ? readFileSync(file, "utf8")
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Decides on a write by a file tool.
 *
 * @param {string} agent
 * @param {unknown} raw The path the tool was given.
 * @param {string} cwd
 * @param {import("./guardPaths.mjs").Context} context
 * @returns {Decision}
 */
function decideFile(agent, raw, cwd, context) {
  const place = resolvePath(raw, cwd, context.platform);
  if (canWrite(place, context)) {
    return { allow: true };
  }
  const shown = typeof raw === "string" && raw !== "" ? raw : "a missing path";
  return refuse(agent, `writing ${shown} is outside .claude/worktrees/<name>/`);
}

/**
 * Decides on a Bash command.
 *
 * @param {string} agent
 * @param {unknown} command
 * @param {string} cwd
 * @param {import("./guardPaths.mjs").Context} context
 * @returns {Decision}
 */
function decideCommand(agent, command, cwd, context) {
  const here = resolvePath(cwd, null, context.platform);
  const walk = () => ({
    cwd: here === undefined ? null : show(here),
    context,
    depth: 0,
  });
  const text = typeof command === "string" ? command : "";
  const listed = checkAllowlist(text, agent, walk());
  if (listed !== undefined) {
    return refuseCommand(agent, listed);
  }
  const shell = checkCommand(text, walk());
  return shell === undefined
    ? { allow: true }
    : refuseCommand(agent, `${shell}. ${INSTEAD}`);
}

/**
 * Decides whether a tool call may go ahead.
 *
 * @param {Record<string, any>} input The hook input Claude Code sends.
 * @param {object} [options]
 * @param {string} [options.projectDir] The project folder (`CLAUDE_PROJECT_DIR`).
 * @param {import("./guardPaths.mjs").Platform} [options.platform] Defaults to this system.
 * @param {(p: string) => string} [options.realpath] Follows symbolic links.
 * @param {string[]} [options.tempDirs] The system's temporary folders.
 * @param {(p: string) => string | undefined} [options.readText] Reads a worktree's `.git` file.
 * @returns {Decision}
 */
export function decide(input, options = {}) {
  const agent = input.agent_type;
  if (typeof agent !== "string" || !READ_ONLY_AGENTS.includes(agent)) {
    return { allow: true };
  }
  const tool = String(input.tool_name);
  const field = FILE_TOOLS.get(tool);
  if (field === undefined && tool !== "Bash") {
    return { allow: true };
  }
  const platform = options.platform ?? thisPlatform();
  const cwd = typeof input.cwd === "string" ? input.cwd : "";
  const project = projectOf(options.projectDir, cwd, platform);
  if (project === undefined) {
    return refuse(
      agent,
      "the project folder could not be found, so no path can be checked",
    );
  }
  const context = {
    platform,
    realpath: options.realpath ?? realpathOfExisting,
    tempDirs: options.tempDirs ?? defaultTempDirs(),
    readText: options.readText ?? readSmallText,
    zone: { root: project.root, segments: [...project.segments, ...ZONE] },
  };
  const toolInput = input.tool_input ?? {};
  return field === undefined
    ? decideCommand(agent, toolInput.command, cwd, context)
    : decideFile(agent, toolInput[field], cwd, context);
}

/**
 * Runs the hook on its input text and says how Claude Code should be told.
 *
 * Only a call by a guarded agent can be blocked (exit code 2). Input that
 * cannot be read, or that names no guarded agent, is let through with a
 * warning, so a fault in the guard never stops the main session or the
 * `implementer`. A fault while deciding on a guarded agent's call blocks it,
 * because that is the caller the guard exists for.
 *
 * @param {string} raw The text on standard input.
 * @param {{ CLAUDE_PROJECT_DIR?: string }} [env]
 * @param {{ platform?: import("./guardPaths.mjs").Platform, realpath?: (p: string) => string, tempDirs?: string[] }} [options]
 * @returns {{ code: 0 | 2, message?: string }}
 */
export function runHook(raw, env = {}, options = {}) {
  /** @type {unknown} */
  let input;
  try {
    input = parseHookInput(raw);
  } catch {
    return {
      code: 0,
      message:
        "guardWrites could not read the hook input, so it did not check this call.",
    };
  }
  if (!isReviewerCall(input)) {
    return { code: 0 };
  }
  try {
    const decision = decide(input, {
      projectDir: env.CLAUDE_PROJECT_DIR,
      ...options,
    });
    return "reason" in decision
      ? { code: 2, message: decision.reason }
      : { code: 0 };
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return {
      code: 2,
      message: `guardWrites could not decide on this call by ${input.agent_type} (${why}), so it blocked the call. ${INSTEAD}`,
    };
  }
}
