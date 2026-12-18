// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { spawnSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

/**
 * Where npm's command line script is, so it can be run with `node` on every
 * system. `npm run` sets `npm_execpath`; run directly, the script sits in the
 * folder that holds the node binary (the Windows installer) or beside it
 * (`lib/node_modules`, which Unix installers and version managers use).
 *
 * @param {NodeJS.ProcessEnv} [env] The environment to read.
 * @param {string} [execPath] The node binary.
 * @returns {string} The absolute path of `npm-cli.js`.
 */
export function npmCliPath(env = process.env, execPath = process.execPath) {
  const fromEnv = env.npm_execpath;
  if (fromEnv && /npm-cli\.[cm]?js$/.test(fromEnv) && existsSync(fromEnv)) {
    return fromEnv;
  }
  const folder = path.dirname(execPath);
  const candidates = [
    path.join(folder, "node_modules", "npm", "bin", "npm-cli.js"),
    path.join(folder, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"),
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (found === undefined) {
    throw new Error(
      "Could not find npm. Run this through `npm run`, which tells it where npm is.",
    );
  }
  return found;
}

const USER_CONFIG = "npmrc-user";
const GLOBAL_CONFIG = "npmrc-global";

/** Names the public registry for the `@mapcairn` scope, which a configuration could otherwise point elsewhere. */
export const SCOPE_REGISTRY_FLAG =
  "--@mapcairn:registry=https://registry.npmjs.org/";

/** The throwaway home while `runInSandbox` runs, otherwise null. */
/** @type {string | null} */
let sandboxHome = null;

/**
 * The environment without what could point a child at this repository: the
 * `npm_*` variables that `npm run` sets (a child npm reads them as its
 * configuration, so one that inherits `npm_config_local_prefix` would work on
 * the repository, not on the folder it is run in) and `NODE_PATH` (a node
 * child would resolve packages from it). Inside `runInSandbox` it is the
 * allowlisted environment of the sandbox instead.
 *
 * @param {NodeJS.ProcessEnv} [env] The environment to filter.
 * @returns {NodeJS.ProcessEnv}
 */
export function isolatedEnvironment(env = process.env) {
  if (sandboxHome !== null) {
    return sandboxedEnvironment(sandboxHome, env);
  }
  return Object.fromEntries(
    Object.entries(env).filter(
      ([name]) =>
        !(
          name.toLowerCase().startsWith("npm_") ||
          name.toUpperCase() === "NODE_PATH"
        ),
    ),
  );
}

/**
 * The only variables a child that runs code from the registry may inherit
 * (compared in upper case, because Windows ignores the case of a name): the
 * search path, the system folders Windows and its tools need, the temporary
 * folder, the locale and the terminal. Everything else is left out, so no
 * token (`NODE_AUTH_TOKEN`, `NPM_TOKEN`, `GH_TOKEN`, `GITHUB_TOKEN`), no
 * `NODE_OPTIONS` and no proxy address with a password in it reaches that code.
 */
const SANDBOX_ALLOWLIST = new Set([
  "PATH",
  "PATHEXT",
  "SYSTEMROOT",
  "SYSTEMDRIVE",
  "WINDIR",
  "COMSPEC",
  "OS",
  "PROCESSOR_ARCHITECTURE",
  "PROGRAMFILES",
  "PROGRAMDATA",
  "TEMP",
  "TMP",
  "TMPDIR",
  "LANG",
  "LC_ALL",
  "LC_CTYPE",
  "TERM",
]);

/** Variables that name a per-user folder: they point at the sandbox home when the system has them. */
const HOME_VARIABLES = ["HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA"];

/**
 * Where Playwright keeps its browsers by default, which moves with `HOME`, so
 * the sandbox names the real folder (`PLAYWRIGHT_BROWSERS_PATH` wins when set).
 *
 * @param {NodeJS.ProcessEnv} env
 * @param {string} home The real home folder.
 * @param {NodeJS.Platform} platform
 * @returns {string}
 */
function playwrightBrowsersPath(env, home, platform) {
  if (env.PLAYWRIGHT_BROWSERS_PATH) {
    return env.PLAYWRIGHT_BROWSERS_PATH;
  }
  if (platform === "darwin") {
    return path.join(home, "Library", "Caches", "ms-playwright");
  }
  if (platform === "win32") {
    return path.join(env.LOCALAPPDATA ?? home, "ms-playwright");
  }
  return path.join(
    env.XDG_CACHE_HOME ?? path.join(home, ".cache"),
    "ms-playwright",
  );
}

/**
 * The environment for code that comes from the registry (an install, a build,
 * a browser run): only the allowlisted variables, with every home folder
 * pointed at the throwaway `home`. That keeps environment tokens, `NODE_OPTIONS`
 * and npm's user configuration away from the children. It filters the
 * environment only: it is not a filesystem or network sandbox, and code that
 * runs can still read any file the user can, such as the real `~/.npmrc`. The
 * protection that matters is the checks before anything runs (the digest
 * comparison, the provenance listing and `npm audit signatures`).
 *
 * @param {string} home The throwaway home folder.
 * @param {NodeJS.ProcessEnv} [env] The environment to read.
 * @param {{ realHome?: string, platform?: NodeJS.Platform }} [machine] Replaced in tests.
 * @returns {NodeJS.ProcessEnv}
 */
export function sandboxedEnvironment(
  home,
  env = process.env,
  { realHome = homedir(), platform = process.platform } = {},
) {
  const kept = Object.entries(env).filter(([name]) =>
    SANDBOX_ALLOWLIST.has(name.toUpperCase()),
  );
  const homes = HOME_VARIABLES.filter(
    (name) =>
      name === "HOME" ||
      name === "USERPROFILE" ||
      Object.keys(env).some((key) => key.toUpperCase() === name),
  ).map((name) => [name, home]);
  return {
    ...Object.fromEntries(kept),
    ...Object.fromEntries(homes),
    PLAYWRIGHT_BROWSERS_PATH: playwrightBrowsersPath(env, realHome, platform),
  };
}

/**
 * Runs a function with every child process of this module's helpers
 * (`runNpm` and `isolatedEnvironment`) given the sandboxed environment, and
 * every npm call given empty user and global configuration files in `home` and
 * the public registry for the default and the `@mapcairn` scope (an environment
 * filter, not a sandbox: see `sandboxedEnvironment`).
 *
 * @template T
 * @param {string} home The throwaway home folder.
 * @param {() => T} run
 * @returns {T}
 */
export function runInSandbox(home, run) {
  const before = sandboxHome;
  writeFileSync(path.join(home, USER_CONFIG), "");
  writeFileSync(path.join(home, GLOBAL_CONFIG), "");
  sandboxHome = home;
  try {
    return run();
  } finally {
    sandboxHome = before;
  }
}

/**
 * Options for `rmSync` that retry a removal that fails because Windows still
 * holds a file open (`EBUSY`, `EPERM`, `ENOTEMPTY`), as it often does for a
 * moment after a build or a browser has exited.
 */
export const REMOVE_OPTIONS = {
  recursive: true,
  force: true,
  maxRetries: 10,
  retryDelay: 200,
};

/**
 * The options every sandboxed npm call gets: the public registry for the
 * default and the `@mapcairn` scope, and the empty configuration files of the
 * throwaway home as the user and global configuration.
 *
 * @param {string} home The throwaway home folder.
 * @returns {string[]}
 */
export function sandboxNpmPins(home) {
  return [
    REGISTRY_FLAG,
    SCOPE_REGISTRY_FLAG,
    `--userconfig=${path.join(home, USER_CONFIG)}`,
    `--globalconfig=${path.join(home, GLOBAL_CONFIG)}`,
  ];
}

/**
 * Runs npm with an argument array and no shell, so it behaves the same on
 * every system, and with none of the `npm run` variables.
 *
 * @param {string[]} args The npm arguments.
 * @param {import("node:child_process").SpawnSyncOptions} options Spawn options.
 * @returns {import("node:child_process").SpawnSyncReturns<string>}
 */
export function runNpm(args, options = {}) {
  const pins = sandboxHome === null ? [] : sandboxNpmPins(sandboxHome);
  return /** @type {import("node:child_process").SpawnSyncReturns<string>} */ (
    spawnSync(process.execPath, [npmCliPath(), ...pins, ...args], {
      encoding: "utf8",
      env: isolatedEnvironment(),
      ...options,
    })
  );
}

/**
 * The listing of the one package `npm pack --json` printed. npm 11 prints an
 * array of listings; npm 12 prints an object keyed by package name.
 *
 * @param {string} output The standard output of `npm pack --json`.
 * @returns {any} The package's listing (`filename`, `files`, `size`, ...).
 */
export function parsePackListing(output) {
  const [listing] = Object.values(JSON.parse(output));
  if (listing === undefined) {
    throw new Error("npm pack --json listed no package.");
  }
  return listing;
}

/** The public registry, named on every command that reads or installs from it, so a configuration cannot point the default registry elsewhere (the `@mapcairn` scope has its own flag, `SCOPE_REGISTRY_FLAG`, added to every sandboxed call). */
export const REGISTRY_FLAG = "--registry=https://registry.npmjs.org/";

/**
 * Options for reading the registry: the repository's three-day minimum release
 * age hides a version published a moment ago from `npm view`, which a release
 * check must see (a read installs nothing, so the rule for installs is
 * intact); the registry is named; and `--prefer-online` revalidates npm's
 * cache, so a read does not answer from an old copy.
 */
export const REGISTRY_READ_FLAGS = [
  "--min-release-age=0",
  REGISTRY_FLAG,
  "--prefer-online",
];

/**
 * Whether npm's error output says the registry does not have the package.
 *
 * @param {string} stderr
 * @returns {boolean}
 */
export function isNotFound(stderr) {
  return /E404|404 Not Found/.test(stderr);
}

/**
 * Whether children currently run in the sandbox (`runInSandbox`).
 *
 * @returns {boolean}
 */
export function inSandbox() {
  return sandboxHome !== null;
}
