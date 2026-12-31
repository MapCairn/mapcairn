// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Decides, for the `verify` job of `.github/workflows/release.yml`, whether a
 * run has something to release. The rules live here and not in the workflow so
 * they have tests, and so nothing from a pull request or an input is ever
 * pasted into a shell line.
 *
 *   node scripts/release/verifyRelease.mjs decide
 *   node scripts/release/verifyRelease.mjs tarballs <version> <folder>
 *   node scripts/release/verifyRelease.mjs package-state <name> <version>
 *   node scripts/release/verifyRelease.mjs dependencies <name> <version> <folder>
 *   node scripts/release/verifyRelease.mjs confirm-published <name> <version>
 *   node scripts/release/verifyRelease.mjs dist-tag <version>
 *   node scripts/release/verifyRelease.mjs moves-next <version>
 *
 * `decide` reads these environment variables: `EVENT_NAME` (`push` or
 * `workflow_dispatch`), `MODE` and `VERSION_INPUT` (the dispatch inputs),
 * `GITHUB_SHA`, `GITHUB_OUTPUT` (where the job outputs go) and `GH_TOKEN`
 * (to read the pull request). It writes the outputs `release`, `version`
 * and `prerelease`. `dist-tag` and `moves-next` read the tags when the
 * publishing job asks, because its approval or a re-run can come after a newer
 * version is tagged. Whether a package is on npm is read
 * per package, by the publishing loop, through `package-state`.
 *
 * Exit codes: 0 decided (a push that is not a release is a green run that
 * skips the later jobs), 1 a dispatched run was refused or something could
 * not be read, 2 wrong usage.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, readdirSync } from "node:fs";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isEntryPoint } from "../entryPoint.mjs";
import { isNotFound, REGISTRY_READ_FLAGS, runNpm } from "./npm.mjs";
import {
  compareVersions,
  isPrerelease,
  parseVersion,
  releaseTags,
} from "./semver.mjs";
import { git, REPOSITORY, run } from "./tools.mjs";
import { SDK_NAMES } from "./workspaces.mjs";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

/** The manifests of the SDK packages, which a release changes together. */
export const SDK_MANIFEST_FILES = SDK_NAMES.map(
  (name) => `packages/${name.replace("@mapcairn/", "")}/package.json`,
);

/** The subject of a Release pull request's squash commit. */
const RELEASE_SUBJECT = /^chore\(release\): v(\S+) \(#([1-9]\d{0,9})\)$/;

/**
 * How long `confirm-published` waits between two reads of the registry after
 * an upload: the registry can answer not found for minutes after it accepted a
 * version (core showed about 2 minutes after its publish in the first run from
 * CI, and 3 minutes or more has been seen). The delay doubles from 5 seconds
 * up to a ceiling of `CONFIRM_MAX_DELAY_MS` on each wait, until the waits add
 * up to `CONFIRM_WINDOW_MS`. There is one read before the first wait and one
 * after the last, so the reads number one more than the delays. The release
 * workflow's `npm` job timeout must leave room for every SDK package at this
 * window (`releaseWorkflow.test.ts` checks it).
 */
export const CONFIRM_MAX_DELAY_MS = 60_000;
const CONFIRM_FIRST_DELAY_MS = 5000;
const CONFIRM_WINDOW_MS = 10 * 60_000;

/** @returns {number[]} The waits between reads, in milliseconds. */
function confirmDelays() {
  const delays = [];
  let total = 0;
  let next = CONFIRM_FIRST_DELAY_MS;
  while (total < CONFIRM_WINDOW_MS) {
    delays.push(next);
    total += next;
    next = Math.min(next * 2, CONFIRM_MAX_DELAY_MS);
  }
  return delays;
}

export const CONFIRM_DELAYS_MS = confirmDelays();

/** The registry that `confirm-published` reads a version's own document from. */
const REGISTRY_URL = "https://registry.npmjs.org";

/**
 * What the registry said to a read, in the shape of a finished `npm view`.
 *
 * @typedef {{ status: number | null, stdout: string, stderr: string }} RegistryAnswer
 */

/** The modes a dispatched run takes. */
const MODES = ["rehearse", "publish-existing"];

/** An error for a dispatched run that must not go on. */
export class ReleaseRefused extends Error {}

/**
 * @typedef {object} Decision
 * @property {boolean} release Whether the later jobs have work.
 * @property {string | null} version
 * @property {boolean} prerelease
 * @property {string} reason One sentence for the run's log.
 */

/**
 * @param {string} reason
 * @returns {Decision}
 */
function skip(reason) {
  return {
    release: false,
    version: null,
    prerelease: false,
    reason,
  };
}

/**
 * The dist-tag a version is published under: `next` for the newest prerelease,
 * `latest` for a release that is the newest, and `previous` for a version
 * that is older than one already tagged (a prerelease older than any tag, a
 * release older than a release), so an old version never takes `next` or
 * `latest` back.
 *
 * @param {string} version
 * @param {string[]} tagNames The existing `v*` tags.
 * @returns {string}
 */
export function distTagFor(version, tagNames) {
  const parsed = parseVersion(version);
  if (parsed === null) {
    return "next";
  }
  const newer = releaseTags(tagNames).filter(
    (entry) => compareVersions(entry.version, parsed) > 0,
  );
  if (isPrerelease(parsed)) {
    return newer.length > 0 ? "previous" : "next";
  }
  return newer.some((entry) => !isPrerelease(entry.version))
    ? "previous"
    : "latest";
}

/**
 * Whether `next` moves to a version once it is published: for a stable release
 * with no newer tag of any kind, so someone who installs `next` never gets
 * something older than `latest`, and a newer release candidate keeps `next`.
 *
 * @param {string} version
 * @param {string[]} tagNames The existing `v*` tags.
 * @returns {boolean}
 */
export function movesNext(version, tagNames) {
  const parsed = parseVersion(version);
  if (parsed === null || isPrerelease(parsed)) {
    return false;
  }
  return releaseTags(tagNames).every(
    (entry) => compareVersions(entry.version, parsed) <= 0,
  );
}

/**
 * @param {string} version
 * @param {string} reason
 * @returns {Decision}
 */
function proceed(version, reason) {
  const parsed = parseVersion(version);
  return {
    release: true,
    version,
    prerelease: parsed !== null && isPrerelease(parsed),
    reason,
  };
}

/**
 * Decides whether a push to `main` is a release: the head commit must be a
 * Release pull request's squash commit. A push that is not a release returns
 * a reason and no work, so the run ends green and skips the later jobs.
 *
 * @param {object} sources What the run can read; a test supplies fakes.
 * @param {() => string} sources.headSubject The subject of the commit that was pushed.
 * @param {() => string} sources.headSha
 * @param {(ref: string) => Record<string, string | null>} sources.manifestVersions The version in each SDK manifest at `HEAD` or `HEAD^`, null where it cannot be read.
 * @param {() => string[]} sources.tags The names of the existing `v*` tags.
 * @param {(number: number) => { merged: boolean, base: string, mergeCommit: string | null, labels: string[] } | null} sources.pullRequest
 * @returns {Decision}
 * @throws {ReleaseRefused} When a push that looks like a release cannot be checked.
 */
export function decidePush(sources) {
  const subject = RELEASE_SUBJECT.exec(sources.headSubject());
  if (subject === null) {
    return skip(
      "the head commit's subject is not `chore(release): v<version> (#<number>)`, so this push is not a release",
    );
  }
  const [, version, numberText] = subject;
  const parsed = parseVersion(version);
  if (parsed === null) {
    return skip(
      `the subject's version ${JSON.stringify(version)} is not a version`,
    );
  }
  const number = Number(numberText);

  const after = sources.manifestVersions("HEAD");
  const before = sources.manifestVersions("HEAD^");
  const unchanged = SDK_MANIFEST_FILES.filter(
    (file) => after[file] !== version || before[file] === version,
  );
  if (unchanged.length > 0) {
    return skip(
      `the commit does not change the version to ${version} in ${unchanged.join(", ")}`,
    );
  }

  const tag = `v${version}`;
  const tagNames = sources.tags();
  if (tagNames.includes(tag)) {
    return skip(`the tag ${tag} already exists`);
  }
  const newer = releaseTags(tagNames)
    .filter((entry) => compareVersions(entry.version, parsed) > 0)
    .at(-1);
  if (newer !== undefined) {
    return skip(
      `${version} is not newer than ${newer.tag}, which is already tagged`,
    );
  }

  const pullRequest = sources.pullRequest(number);
  if (pullRequest === null) {
    throw new ReleaseRefused(
      `This push looks like a release, but pull request #${number} could not be read, so it is not skipped quietly. Re-run the failed job once GitHub answers.`,
    );
  }
  if (!pullRequest.merged || pullRequest.base !== "main") {
    return skip(`pull request #${number} was not merged into main`);
  }
  if (!pullRequest.labels.includes("release")) {
    return skip(`pull request #${number} does not carry the release label`);
  }
  if (pullRequest.mergeCommit !== sources.headSha()) {
    return skip(
      `pull request #${number} was not merged as the commit that was pushed`,
    );
  }
  return proceed(
    version,
    `pull request #${number} is a merged Release pull request for ${version}`,
  );
}

/**
 * Decides a dispatched run. Someone asked for it, so a check that fails is an
 * error and not a skip.
 *
 * @param {object} input
 * @param {string} input.mode `rehearse` or `publish-existing`.
 * @param {string} input.version The `version` input.
 * @param {() => Record<string, string | null>} input.manifestVersions The version in each SDK manifest on the commit being run.
 * @param {() => string[]} input.tags The names of the existing `v*` tags.
 * @returns {Decision}
 * @throws {ReleaseRefused}
 */
export function decideDispatch({ mode, version, manifestVersions, tags }) {
  if (parseVersion(version) === null) {
    throw new ReleaseRefused(
      `${JSON.stringify(version)} is not a version such as 0.1.0 or 0.1.0-rc.1.`,
    );
  }
  if (!MODES.includes(mode)) {
    throw new ReleaseRefused(
      `The mode ${JSON.stringify(mode)} is not one of ${MODES.join(", ")}.`,
    );
  }
  if (mode === "publish-existing") {
    if (!tags().includes(`v${version}`)) {
      throw new ReleaseRefused(`There is no tag v${version} to publish from.`);
    }
    return proceed(
      version,
      `publishing the existing release v${version} to npm`,
    );
  }
  const found = manifestVersions();
  const different = SDK_MANIFEST_FILES.filter(
    (file) => found[file] !== version,
  );
  if (different.length > 0) {
    throw new ReleaseRefused(
      `A rehearsal of ${version} needs every SDK manifest on main to carry it; ${different.join(", ")} does not.`,
    );
  }
  return proceed(version, `rehearsing ${version} on main`);
}

/**
 * What is wrong with a set of tarballs for a release.
 *
 * @param {string} version
 * @param {Record<string, { name: string, version: string }>} manifests Each tarball's file name and its `package.json`.
 * @returns {string[]}
 */
export function tarballVersionProblems(version, manifests) {
  /** @type {string[]} */
  const problems = [];
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const [file, manifest] of Object.entries(manifests)) {
    if (!SDK_NAMES.includes(manifest.name)) {
      problems.push(`${file} is not one of the SDK packages`);
      continue;
    }
    counts.set(manifest.name, (counts.get(manifest.name) ?? 0) + 1);
    const expected = `mapcairn-${manifest.name.replace("@mapcairn/", "")}-${version}.tgz`;
    if (file !== expected) {
      problems.push(`${file} should be named ${expected}`);
    }
    if (manifest.version !== version) {
      problems.push(
        `${file} holds ${manifest.name} ${manifest.version}, not ${version}`,
      );
    }
  }
  for (const [name, count] of counts) {
    if (count > 1) {
      problems.push(`more than one tarball for ${name}`);
    }
  }
  for (const name of SDK_NAMES.filter((entry) => !counts.has(entry))) {
    problems.push(`no tarball for ${name}`);
  }
  return problems;
}

/**
 * What the registry says about one version of one package, for the publishing
 * loop: published (skip it), missing (publish it), or an error (stop).
 *
 * @param {{ status: number | null, stdout: string, stderr: string }} result The result of `npm view <name>@<version> version`.
 * @param {string} version
 * @returns {"published" | "missing"}
 * @throws {Error} On any other answer, with npm's error text.
 */
export function packageState(result, version) {
  if (result.status === 0) {
    const found = result.stdout.trim();
    if (found === version) {
      return "published";
    }
    throw new Error(
      `The registry answered ${JSON.stringify(found)} when asked for version ${version}.`,
    );
  }
  if (isNotFound(result.stderr)) {
    return "missing";
  }
  throw new Error(`Could not ask the registry:\n${result.stderr.trim()}`);
}

/**
 * What the registry says about one package for the publishing loop, which
 * handles each package on its own: `published` (this version is on npm, so
 * skip it), `missing` (the package is on npm and this version is not, so
 * publish it) or `new` (npm has no such package, so trusted publishing cannot
 * publish it: its first upload is by hand). The package is read only when the
 * version is not found, and an answer that is neither found nor not found
 * throws, so an outage is never taken for a first publish.
 *
 * @param {RegistryAnswer} versionResult The result of `npm view <name>@<version> version`.
 * @param {string} version
 * @param {() => RegistryAnswer} readPackage Runs `npm view <name> version`.
 * @returns {"published" | "missing" | "new"}
 * @throws {Error} On any other answer, with npm's error text.
 */
export function packagePublishState(versionResult, version, readPackage) {
  if (packageState(versionResult, version) === "published") {
    return "published";
  }
  const result = readPackage();
  if (result.status === 0) {
    return "missing";
  }
  if (isNotFound(result.stderr)) {
    return "new";
  }
  throw new Error(`Could not ask the registry:\n${result.stderr.trim()}`);
}

/**
 * Reads the registry until a version that was just published appears, so a
 * publish that npm reported as done is never taken on trust. Each read asks
 * twice: for the packument and for the version's own document, which can show
 * a new version sooner than a cached packument. Either one showing the version
 * is enough. A not-found answer from both is read again after the next wait in
 * `CONFIRM_DELAYS_MS`; any other answer stops at once.
 *
 * @param {object} input
 * @param {string} input.name An SDK package name.
 * @param {string} input.version
 * @param {() => RegistryAnswer | Promise<RegistryAnswer>} input.view Runs `npm view <name>@<version> version`.
 * @param {() => RegistryAnswer | Promise<RegistryAnswer>} input.viewVersion Reads the version's own document, `/<name>/<version>`.
 * @param {(milliseconds: number) => Promise<void>} input.wait Waits between two reads.
 * @returns {Promise<void>}
 * @throws {Error} When the version does not appear, or the registry answers anything else.
 */
export async function confirmPublished({
  name,
  version,
  view,
  viewVersion,
  wait,
}) {
  for (const delay of [...CONFIRM_DELAYS_MS, null]) {
    const answers = [packageState(await view(), version)];
    answers.push(packageState(await viewVersion(), version));
    if (answers.includes("published")) {
      return;
    }
    if (delay !== null) {
      await wait(delay);
    }
  }
  throw new Error(
    `${name}@${version} did not appear on the registry after ${CONFIRM_DELAYS_MS.length + 1} reads. Check npm before you re-run the failed jobs.`,
  );
}

/**
 * Reads a version's own document from the registry, as `npm view` answers:
 * a found version has status 0 and its number on stdout, a missing one carries
 * `E404` on stderr, and anything else is an error.
 *
 * @param {string} name An SDK package name.
 * @param {string} version
 * @param {typeof https.get} [get] The HTTP getter, replaced in tests.
 * @returns {Promise<RegistryAnswer>}
 */
export function readVersionDocument(name, version, get = https.get) {
  const url = `${REGISTRY_URL}/${name.replaceAll("/", "%2f")}/${version}`;
  const failed = (stderr) => ({ status: 1, stdout: "", stderr });
  return new Promise((resolve) => {
    const request = get(
      url,
      { headers: { accept: "application/json" }, timeout: 30_000 },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("error", (error) =>
          resolve(failed(`Could not read ${url}: ${error.message}`)),
        );
        response.on("end", () => {
          if (response.statusCode === 404) {
            resolve(failed(`npm error code E404 (${url})`));
            return;
          }
          if (response.statusCode !== 200) {
            resolve(failed(`${url} answered ${response.statusCode}`));
            return;
          }
          try {
            const document = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            resolve({
              status: 0,
              stdout: String(document.version ?? ""),
              stderr: "",
            });
          } catch (error) {
            resolve(failed(`Could not read ${url}: ${error.message}`));
          }
        });
      },
    );
    request.on("timeout", () => request.destroy(new Error("timed out")));
    request.on("error", (error) =>
      resolve(failed(`Could not read ${url}: ${error.message}`)),
    );
  });
}

/**
 * The version of each SDK manifest at a git ref.
 *
 * @param {string} ref
 * @returns {Record<string, string | null>}
 */
function versionsAt(ref) {
  return Object.fromEntries(
    SDK_MANIFEST_FILES.map((file) => {
      const shown = git(["show", `${ref}:${file}`], ROOT);
      if (!shown.ok) {
        return [file, null];
      }
      try {
        return [file, String(JSON.parse(shown.stdout).version)];
      } catch {
        return [file, null];
      }
    }),
  );
}

/**
 * The names of the `v*` tags in this clone. A failed read is an error, because
 * no tags would make any version look like the newest one.
 *
 * @returns {string[]}
 * @throws {ReleaseRefused}
 */
function tagsLocally() {
  const result = git(["tag", "--list", "v*"], ROOT);
  if (!result.ok) {
    throw new ReleaseRefused(`Could not read the tags: ${result.stderr}`);
  }
  return result.stdout.split(/\r?\n/).filter(Boolean);
}

/**
 * @param {number} number
 * @returns {{ merged: boolean, base: string, mergeCommit: string | null, labels: string[] } | null}
 */
function readPullRequest(number) {
  const result = run(
    "gh",
    ["api", `repos/${REPOSITORY}/pulls/${number}`],
    ROOT,
  );
  if (!result.ok) {
    return null;
  }
  const data = JSON.parse(result.stdout);
  return {
    merged: data.merged === true,
    base: String(data.base?.ref ?? ""),
    mergeCommit: data.merge_commit_sha ?? null,
    labels: (data.labels ?? []).map((/** @type {{ name: string }} */ label) =>
      String(label.name),
    ),
  };
}

/**
 * The MapCairn packages a manifest depends on, in its dependencies, peer
 * dependencies and optional dependencies, once each and sorted. The publishing
 * loop uses it to skip a package that would be published against a package
 * npm does not have.
 *
 * @param {{ dependencies?: Record<string, string>, peerDependencies?: Record<string, string>, optionalDependencies?: Record<string, string> }} manifest
 * @returns {string[]}
 */
export function internalDependencies(manifest) {
  const names = [
    manifest.dependencies,
    manifest.peerDependencies,
    manifest.optionalDependencies,
  ].flatMap((group) => Object.keys(group ?? {}));
  return [
    ...new Set(names.filter((name) => name.startsWith("@mapcairn/"))),
  ].sort();
}

/**
 * Reads one tarball's whole `package.json` with the system `tar`.
 *
 * @param {string} file
 * @returns {Record<string, any>}
 */
function readTarballPackageJson(file) {
  const result = spawnSync("tar", ["-xOzf", file, "package/package.json"], {
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`Could not read package.json from ${file}.`);
  }
  return JSON.parse(result.stdout);
}

/**
 * Reads one tarball's name and version.
 *
 * @param {string} file
 * @returns {{ name: string, version: string }}
 */
function readTarballManifest(file) {
  const manifest = readTarballPackageJson(file);
  return { name: String(manifest.name), version: String(manifest.version) };
}

/**
 * Writes job outputs to the file GitHub Actions provides, or to the log when
 * the script is run by hand.
 *
 * @param {Record<string, string>} outputs
 */
function writeOutputs(outputs) {
  const lines = Object.entries(outputs).map(
    ([key, value]) => `${key}=${value}`,
  );
  const file = process.env.GITHUB_OUTPUT;
  if (file === undefined) {
    console.log(lines.join("\n"));
    return;
  }
  appendFileSync(file, `${lines.join("\n")}\n`);
}

/** Decides the run from the environment and writes the job outputs. */
function decideFromEnvironment() {
  const { EVENT_NAME, MODE = "", VERSION_INPUT = "" } = process.env;
  /** @type {Decision} */
  let decision;
  if (EVENT_NAME === "push") {
    decision = decidePush({
      headSubject: () =>
        git(["log", "-1", "--format=%s", "HEAD"], ROOT).stdout.trim(),
      headSha: () => git(["rev-parse", "HEAD"], ROOT).stdout.trim(),
      manifestVersions: versionsAt,
      tags: tagsLocally,
      pullRequest: readPullRequest,
    });
  } else if (EVENT_NAME === "workflow_dispatch") {
    decision = decideDispatch({
      mode: MODE,
      version: VERSION_INPUT,
      manifestVersions: () => versionsAt("HEAD"),
      tags: tagsLocally,
    });
  } else {
    throw new ReleaseRefused(`The event ${EVENT_NAME} does not release.`);
  }
  console.log(decision.reason);

  writeOutputs({
    release: String(decision.release),
    version: decision.version ?? "",
    prerelease: String(decision.prerelease),
  });
}

/**
 * Runs `npm view <spec> version` against the registry.
 *
 * @param {string} spec A package name, with a version when one is asked for.
 * @returns {RegistryAnswer}
 */
function readFromNpm(spec) {
  const result = runNpm(["view", spec, "version", ...REGISTRY_READ_FLAGS], {
    cwd: ROOT,
  });
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

/**
 * Prints `published`, `missing` or `new` for one package version
 * (`packagePublishState`), and fails on any other answer, so the publishing
 * loop never treats an error as "not there".
 *
 * @param {string} name An SDK package name.
 * @param {string} version
 */
function printPackageState(name, version) {
  if (!SDK_NAMES.includes(name)) {
    throw new ReleaseRefused(`${JSON.stringify(name)} is not an SDK package.`);
  }
  if (parseVersion(version) === null) {
    throw new ReleaseRefused(`${JSON.stringify(version)} is not a version.`);
  }
  console.log(
    packagePublishState(readFromNpm(`${name}@${version}`), version, () =>
      readFromNpm(name),
    ),
  );
}

/**
 * Fails unless a package version that was just published is on the registry.
 *
 * @param {string} name An SDK package name.
 * @param {string} version
 */
async function confirmFromRegistry(name, version) {
  if (!SDK_NAMES.includes(name)) {
    throw new ReleaseRefused(`${JSON.stringify(name)} is not an SDK package.`);
  }
  if (parseVersion(version) === null) {
    throw new ReleaseRefused(`${JSON.stringify(version)} is not a version.`);
  }
  await confirmPublished({
    name,
    version,
    view: () => readFromNpm(`${name}@${version}`),
    viewVersion: () => readVersionDocument(name, version),
    wait: (milliseconds) =>
      new Promise((resolve) => setTimeout(resolve, milliseconds)),
  });
  console.log(`${name}@${version} is on the registry.`);
}

/**
 * Prints, one per line, the MapCairn packages one release tarball depends on.
 *
 * @param {string} name An SDK package name.
 * @param {string} version
 * @param {string} folder The folder that holds the release's tarballs.
 */
function printDependencies(name, version, folder) {
  if (!SDK_NAMES.includes(name)) {
    throw new ReleaseRefused(`${JSON.stringify(name)} is not an SDK package.`);
  }
  if (parseVersion(version) === null) {
    throw new ReleaseRefused(`${JSON.stringify(version)} is not a version.`);
  }
  const file = `mapcairn-${name.replace("@mapcairn/", "")}-${version}.tgz`;
  for (const dependency of internalDependencies(
    readTarballPackageJson(path.join(folder, file)),
  )) {
    console.log(dependency);
  }
}

/** Checks the tarballs in a folder against a version. */
function checkTarballs(version, folder) {
  if (parseVersion(version) === null) {
    throw new ReleaseRefused(`${JSON.stringify(version)} is not a version.`);
  }
  const manifests = Object.fromEntries(
    readdirSync(folder)
      .filter((file) => file.endsWith(".tgz"))
      .sort()
      .map((file) => [file, readTarballManifest(path.join(folder, file))]),
  );
  const problems = tarballVersionProblems(version, manifests);
  for (const problem of problems) {
    console.error(problem);
  }
  if (problems.length > 0) {
    throw new ReleaseRefused("The tarballs are not the release.");
  }
  console.log(`All the tarballs hold version ${version}.`);
}

if (isEntryPoint(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  try {
    if (command === "decide") {
      decideFromEnvironment();
    } else if (command === "tarballs" && rest.length === 2) {
      checkTarballs(rest[0], rest[1]);
    } else if (command === "package-state" && rest.length === 2) {
      printPackageState(rest[0], rest[1]);
    } else if (command === "dependencies" && rest.length === 3) {
      printDependencies(rest[0], rest[1], rest[2]);
    } else if (command === "confirm-published" && rest.length === 2) {
      await confirmFromRegistry(rest[0], rest[1]);
    } else if (command === "dist-tag" && rest.length === 1) {
      console.log(distTagFor(rest[0], tagsLocally()));
    } else if (command === "moves-next" && rest.length === 1) {
      console.log(movesNext(rest[0], tagsLocally()));
    } else {
      console.error(
        "Usage: node scripts/release/verifyRelease.mjs decide | tarballs <version> <folder> | package-state <name> <version> | dependencies <name> <version> <folder> | confirm-published <name> <version> | dist-tag <version> | moves-next <version>",
      );
      process.exitCode = 2;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
