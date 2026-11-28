// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * Reports a pull request whose API reports (`packages/*\/api`) change in a way
 * that is likely breaking when it is not marked as breaking, as an error (see
 * `SEVERITY`). Pull requests are squash-merged with the title as the commit
 * subject, and the release plan reads a `!` there, or a `BREAKING CHANGE:`
 * footer in the body, to choose the version and write the notes.
 *
 *   PR_TITLE=... PR_BODY=... PR_AUTHOR=... PR_LABELS=... BASE_REF=main \
 *     node scripts/apiBreakingCheck.mjs
 *
 * It compares the reports where `HEAD` leaves the base branch (the base tip, in a
 * pull request run) against those at `HEAD`, using the classifier the release plan uses (`apiChanges.mjs`) and the
 * commit reader the release plan uses (`versionRules.mjs`). The text arrives
 * through the environment, so it is data and never part of a shell command.
 */
import { appendFileSync } from "node:fs";
import { isEntryPoint } from "./entryPoint.mjs";
import { skipReason } from "./prBodyCheck.mjs";
import {
  compareApiReports,
  entryNames,
  hasReportBody,
  parseReport,
} from "./release/apiChanges.mjs";
import { tagReports } from "./release/plan.mjs";
import { releaseTags } from "./release/semver.mjs";
import { git } from "./release/tools.mjs";
import { parseCommit } from "./release/versionRules.mjs";
import { SDK_PACKAGES } from "./sdkPackages.mjs";

/**
 * Whether a finding fails the pull request (`error`) or only annotates it
 * (`warning`). It is an error, because the classifier has no known false
 * positive (an added message key and a reformatted declaration are not
 * breaking). A pull request that is really breaking passes by carrying the
 * marker, a `!` in the title or a `BREAKING CHANGE:` footer.
 */
export const SEVERITY = "error";

/**
 * The likely-breaking changes between two sets of API reports. When `released`
 * says what the last release held, two kinds of change are left out because
 * they cannot break anyone: any change in an entry point the release does not
 * have, and a `gained-internal` change to a declaration none of whose names,
 * before or after the change, any released report of any package exports. All
 * packages count because a name reaches hosts through the umbrella too, whose
 * reports mostly hold `export *`. Names are read with the report parser, so a
 * mention inside another declaration does not count. Every other likely
 * breaking change to a released entry point counts, whether or not its name
 * was released.
 *
 * @param {import("./release/apiChanges.mjs").ReportSource} before
 * @param {import("./release/apiChanges.mjs").ReportSource} after
 * @param {import("./release/apiChanges.mjs").ReportSource | null} [released] The reports at the last release tag, or null when there is none.
 * @returns {ReturnType<typeof compareApiReports>}
 */
export function breakingApiChanges(before, after, released = null) {
  return compareApiReports(before, after).filter(
    (change) =>
      change.likelyBreaking &&
      (released === null ||
        (existsInRelease(released, change) &&
          (change.kind !== "gained-internal" ||
            mayBeReleased(released, [before, after], change)))),
  );
}

/**
 * Where the report of the entry point a change is in lives.
 *
 * @param {{ package: string, entry: string }} change
 * @returns {{ folder: string, file: string }}
 */
function reportOf({ package: name, entry }) {
  const folder = `packages/${name.replace("@mapcairn/", "")}/api`;
  return { folder, file: `${entry}.api.md` };
}

/**
 * Whether the entry point a change is in has a report in the released reports.
 *
 * @param {import("./release/apiChanges.mjs").ReportSource} released
 * @param {{ package: string, entry: string }} change
 * @returns {boolean}
 */
function existsInRelease(released, change) {
  const { folder, file } = reportOf(change);
  return released.list(folder).includes(file);
}

/**
 * Every name that any released report of any SDK package exports.
 *
 * @param {import("./release/apiChanges.mjs").ReportSource} released
 * @returns {Set<string> | null} Null when a listed report cannot be read or does not hold its whole `ts` block, so the names are not all known.
 */
function releasedNames(released) {
  /** @type {Set<string>} */
  const names = new Set();
  for (const name of SDK_PACKAGES) {
    const folder = `packages/${name}/api`;
    for (const file of released.list(folder)) {
      const report = released.read(`${folder}/${file}`);
      if (report === null || !hasReportBody(report)) {
        return null;
      }
      for (const entry of parseReport(report).values()) {
        for (const exported of entryNames(entry)) {
          names.add(exported);
        }
      }
    }
  }
  return names;
}

/**
 * The names of the declaration a change is in, as one set of reports holds it.
 *
 * @param {import("./release/apiChanges.mjs").ReportSource} reports
 * @param {{ package: string, entry: string, name: string }} change
 * @returns {string[] | null} Null when the declaration cannot be found.
 */
function declarationNames(reports, change) {
  const { folder, file } = reportOf(change);
  const report = reports.read(`${folder}/${file}`) ?? "";
  const declaration = parseReport(report).get(change.name);
  return declaration === undefined ? null : entryNames(declaration);
}

/**
 * Whether the changed declaration may have been released: a released report
 * exports one of its names from before or after the change. It also counts as
 * released when that cannot be told, because a released report is not whole or
 * the declaration cannot be found, so a read fault never hides a change.
 *
 * @param {import("./release/apiChanges.mjs").ReportSource} released
 * @param {import("./release/apiChanges.mjs").ReportSource[]} sides The reports before and after the change.
 * @param {{ package: string, entry: string, name: string }} change
 * @returns {boolean}
 */
function mayBeReleased(released, sides, change) {
  const exported = releasedNames(released);
  if (exported === null) {
    return true;
  }
  return sides.some((reports) => {
    const names = declarationNames(reports, change);
    return names === null || names.some((name) => exported.has(name));
  });
}

/**
 * Whether the pull request says it is breaking, as the release plan reads a
 * commit: a `!` after the type or scope in the title, or a `BREAKING CHANGE:`
 * footer in the description.
 *
 * @param {string} title
 * @param {string} body
 * @returns {boolean}
 */
export function isMarkedBreaking(title, body) {
  return parseCommit(title.trim(), body).breaking;
}

/**
 * @param {string} title
 * @returns {string} The title with a `!` after its type and scope.
 */
function markedTitle(title) {
  return title.replace(/^([a-z]+(?:\([^)]*\))?):/, "$1!:");
}

/**
 * The lines to show for an unmarked breaking pull request.
 *
 * @param {string} title
 * @param {ReturnType<typeof breakingApiChanges>} changes
 * @returns {string[]}
 */
function findings(title, changes) {
  return [
    `The API reports show a likely breaking change, but the pull request is not marked as breaking, so this check fails. If the change is intended, change the title to \`${markedTitle(title)}\` and end the description with a \`BREAKING CHANGE:\` line that names what was removed or changed, then re-run the job. If it is not intended, revert the change to the API reports.`,
    ...changes.map(
      (change) => `${change.package} (${change.entry}): ${change.detail}`,
    ),
  ];
}

/**
 * Checks a pull request and reports the result.
 *
 * @param {object} input
 * @param {string} input.author The login that opened the pull request.
 * @param {string[]} input.labels The pull request's label names.
 * @param {string} input.title The pull request title.
 * @param {string} input.body The pull request description.
 * @param {import("./release/apiChanges.mjs").ReportSource} input.before The reports at the merge base.
 * @param {import("./release/apiChanges.mjs").ReportSource} input.after The reports in the pull request.
 * @param {import("./release/apiChanges.mjs").ReportSource | null} [input.released] The reports at the last release tag, when there is one.
 * @param {(line: string) => void} input.log Receives the annotations.
 * @param {(text: string) => void} input.summarise Receives the job summary text.
 * @param {"error" | "warning"} [input.severity] How a finding is reported; `SEVERITY` by default.
 * @returns {number} 1 when the finding is an error, otherwise 0.
 */
export function runApiBreakingCheck({
  author,
  labels,
  title,
  body,
  before,
  after,
  released = null,
  log,
  summarise,
  severity = SEVERITY,
}) {
  if (skipReason({ author, labels, title }) !== null) {
    return 0;
  }
  if (isMarkedBreaking(title, body)) {
    return 0;
  }
  const changes = breakingApiChanges(before, after, released);
  if (changes.length === 0) {
    return 0;
  }
  const lines = findings(title, changes);
  for (const line of lines) {
    log(`::${severity} title=Breaking API change::${escapeAnnotation(line)}`);
  }
  summarise(
    `### Breaking API change\n\n${lines.map((line) => `- ${line}`).join("\n")}\n`,
  );
  return severity === "error" ? 1 : 0;
}

/**
 * Escapes text for a workflow command, where `%`, a carriage return and a line
 * feed would otherwise end or change the annotation.
 *
 * @param {string} text
 * @returns {string}
 */
export function escapeAnnotation(text) {
  return text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}

/**
 * The API reports at a release tag, read so that a failure cannot look like an
 * entry point the release never had: every folder is listed with a git call
 * whose result is checked.
 *
 * @param {string} tag
 * @param {string} root
 * @returns {import("./release/apiChanges.mjs").ReportSource}
 * @throws {Error} When git cannot list a folder at the tag, or the tag holds no API report at all, so the tag is no baseline.
 */
export function releasedReports(tag, root) {
  /** @type {Map<string, string[]>} */
  const files = new Map();
  for (const name of SDK_PACKAGES) {
    const folder = `packages/${name}/api`;
    const listed = git(["ls-tree", "--name-only", tag, `${folder}/`], root);
    if (!listed.ok) {
      throw new Error(`The API reports at ${tag} could not be read.`);
    }
    files.set(
      folder,
      listed.stdout
        .split(/\r?\n/)
        .filter((entry) => entry.endsWith(".api.md"))
        .map((entry) => entry.slice(entry.lastIndexOf("/") + 1)),
    );
  }
  if ([...files.values()].every((names) => names.length === 0)) {
    throw new Error(`${tag} holds no API reports, so it is no baseline.`);
  }
  const reports = tagReports(tag, root);
  return {
    list: (folder) => files.get(folder) ?? [],
    read: reports.read,
  };
}

/**
 * The API reports at the base branch and at `HEAD`, read from git.
 *
 * @param {string} baseRef The base branch name; its remote-tracking ref `origin/<name>` is read.
 * @param {string} [root] The repository folder.
 * @returns {{ before: import("./release/apiChanges.mjs").ReportSource, after: import("./release/apiChanges.mjs").ReportSource, released: import("./release/apiChanges.mjs").ReportSource | null } | null} Null when the base tip or the point where `HEAD` left it cannot be found. `released` holds the reports at the newest release tag, or is null when the repository has no release tag.
 * @throws {Error} When the tags cannot be listed or the newest release tag's reports cannot be read.
 */
export function readReports(baseRef, root = ".") {
  const result = git(["merge-base", `origin/${baseRef}`, "HEAD"], root);
  if (!result.ok || result.stdout.trim() === "") {
    return null;
  }
  const tags = git(["tag", "--list", "v*"], root);
  if (!tags.ok) {
    throw new Error("The release tags could not be listed.");
  }
  const lastRelease = releaseTags(
    tags.stdout.split(/\r?\n/).filter(Boolean),
  ).at(-1);
  return {
    before: tagReports(result.stdout.trim(), root),
    after: tagReports("HEAD", root),
    released:
      lastRelease === undefined ? null : releasedReports(lastRelease.tag, root),
  };
}

/**
 * Runs the check from the environment. A fault in reading the reports is a
 * skipped check with a warning, never a failed job.
 *
 * @param {Record<string, string | undefined>} env
 * @param {(line: string) => void} log
 * @param {(text: string) => void} summarise
 * @returns {number}
 */
export function runFromEnvironment(env, log, summarise) {
  try {
    const reports = readReports(env.BASE_REF ?? "main");
    if (reports === null) {
      log(
        "::warning title=Breaking API check skipped::The base branch or its history could not be read.",
      );
      return 0;
    }
    return runApiBreakingCheck({
      author: env.PR_AUTHOR ?? "",
      labels: (env.PR_LABELS ?? "").split(",").filter(Boolean),
      title: env.PR_TITLE ?? "",
      body: env.PR_BODY ?? "",
      ...reports,
      log,
      summarise,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log(
      `::warning title=Breaking API check skipped::${escapeAnnotation(message)}`,
    );
    return 0;
  }
}

if (isEntryPoint(import.meta.url)) {
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  process.exit(
    runFromEnvironment(process.env, console.log, (text) => {
      if (summaryFile !== undefined) {
        appendFileSync(summaryFile, text);
      }
    }),
  );
}
