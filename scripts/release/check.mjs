// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The release readiness report: where the SDK packages stand, in plain
 * English, and the next step for a person. It reads only public data (`git`,
 * `npm pack --dry-run`, `npm view`, `npm whoami`) and changes nothing.
 *
 *   pnpm run release:check
 *
 * The report goes in the Release pull request's description. It names no
 * command the maintainer runs for npm: `docs/guides/releasing.md` has them,
 * and a committed script may not hold such a command (`publishGuard.mjs`).
 *
 * Exit codes: 0 no blocker (warnings and "nothing prepared" included), 1 a
 * blocker, 2 the report could not be built.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isEntryPoint } from "../entryPoint.mjs";
import { SDK_PACKAGES } from "../sdkPackages.mjs";
import { extractNotes } from "./changelog.mjs";
import {
  checkChangelog,
  isShallowClone,
  subjectsSincePreviousTag,
} from "./notesCheck.mjs";
import { isNotFound, REGISTRY_READ_FLAGS, runNpm } from "./npm.mjs";
import { packResults } from "./packCheck.mjs";
import { readmeLinks } from "./readmeLinksCheck.mjs";
import { git, REPOSITORY, run } from "./tools.mjs";
import {
  readSdkState,
  readWorkspaceManifests,
  SDK_NAMES,
} from "./workspaces.mjs";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

/** The version the packages carry until a release is prepared. */
export const UNRELEASED_VERSION = "0.0.0";

const GUIDE = "docs/guides/releasing.md";

/** The predicate type of the SLSA provenance npm records for a package published from CI. */
const SLSA_PROVENANCE = "https://slsa.dev/provenance/v1";
const BYTES_PER_KB = 1000;

/**
 * @typedef {object} RegistryAnswer
 * @property {boolean} exists
 * @property {string} [latest] The newest version the registry resolves.
 * @property {boolean} [provenance] Whether that version carries an attestation.
 */

/**
 * @typedef {object} Facts
 * @property {{ versions: Record<string, string>, consistent: boolean, version: string | null, rangeProblems: string[] }} sdk
 * @property {string[]} privatePackages The SDK packages whose manifest sets `private`.
 * @property {{ hasSection: boolean, findings: string[] }} changelog
 * @property {string[]} tags The release tags, such as `v0.1.0-rc.1`.
 * @property {boolean} releasedAsTagged Whether the current version's tag is an ancestor of HEAD and CHANGELOG.md is as it was at the tag, which is the state between releases and not a Release branch.
 * @property {Array<{ name: string, files: number, size: number, problems: string[] }> | null} tarballs Null when they were not checked.
 * @property {import("./readmeLinksCheck.mjs").LinkFinding[]} readmeLinks The links in the package READMEs that do not resolve.
 * @property {Record<string, RegistryAnswer> | null} registry Null when the registry could not be read.
 * @property {boolean} signedIn Whether `npm whoami` succeeds here.
 * @property {boolean} tokenInEnvironment Whether an npm token variable is set.
 * @property {{ state: "ok" | "missing" | "unprotected" | "unknown", detail?: string }} environment The `npm` environment on GitHub.
 * @property {"present" | "none" | "unknown"} reviewers Whether the `npm` environment requires a reviewer to approve a deployment.
 * @property {boolean | null} adminBypass Whether repository administrators can bypass the environment's protection rules, null when it could not be read.
 * @property {"administrator" | "limited" | "unknown"} identity Whether the session's `gh` identity can read branch protection, which needs administrator access.
 */

/** @param {string} name */
function short(name) {
  return name.replace("@mapcairn/", "");
}

/** @param {number} bytes */
function kilobytes(bytes) {
  return `${Math.round(bytes / BYTES_PER_KB)} kB`;
}

/**
 * Builds the report from facts that have already been read.
 *
 * @param {Facts} facts
 * @returns {{ lines: string[], blockers: string[], warnings: string[] }}
 */
export function buildReport(facts) {
  const { sdk } = facts;
  const prepared = sdk.consistent && sdk.version !== UNRELEASED_VERSION;
  /** @type {string[]} */
  const blockers = [];
  /** @type {string[]} */
  const warnings = [];
  /** @type {string[]} */
  const lines = [];

  /**
   * @param {string} label
   * @param {string} text
   */
  const line = (label, text) => lines.push(`  ${label}: ${text}`);
  /**
   * A line that is also a blocker.
   *
   * @param {string} label
   * @param {string} text
   */
  const blocker = (label, text) => {
    line(label, text);
    blockers.push(`${label}: ${text}`);
  };

  if (!sdk.consistent) {
    lines.push("Release readiness");
  } else if (!prepared) {
    lines.push(
      `Release readiness: nothing is prepared (the packages are at ${UNRELEASED_VERSION}, which means unreleased)`,
    );
  } else {
    lines.push(`Release readiness for v${sdk.version}`);
  }

  versionLines({ sdk, line, blocker });
  privateLines({ facts, prepared, line, blocker });
  readmeLinkLines({ facts, line, blocker });
  if (prepared) {
    notesLines({ facts, line, blocker });
    tagLines({ facts, line, blocker });
    tarballLines({ facts, line, blocker });
  }
  const registry = registryLines({ facts, line });
  environmentLines({ facts, line, blocker });
  reviewerLines({ facts, registry, line, blocker });
  lines.push(...credentialLines({ facts, warnings }));
  lines.push(...identityLines({ facts, warnings }));
  line(
    "Trusted publishing",
    `cannot be read without signing in; the maintainer checks it as ${GUIDE} describes`,
  );
  line(
    "Left for you",
    [
      leftForYou({
        blockers,
        prepared,
        released:
          prepared &&
          facts.releasedAsTagged &&
          facts.tags.includes(`v${sdk.version}`)
            ? sdk.version
            : null,
        registry,
      }),
      ...reviewerWarning({ facts, registry, warnings }),
    ].join(" "),
  );
  return { lines, blockers, warnings };
}

/**
 * @param {object} input
 * @param {Facts["sdk"]} input.sdk
 * @param {(label: string, text: string) => void} input.line
 * @param {(label: string, text: string) => void} input.blocker
 */
function versionLines({ sdk, line, blocker }) {
  if (!sdk.consistent) {
    const found = Object.entries(sdk.versions)
      .map(([name, version]) => `${short(name)} ${version}`)
      .join(", ");
    blocker(
      "Versions",
      `the SDK packages do not share one version (${found}). \`pnpm run release:apply\` sets them together.`,
    );
    return;
  }
  if (sdk.rangeProblems.length > 0) {
    blocker(
      "Versions",
      `all are ${sdk.version}, but an internal range does not match: ${sdk.rangeProblems.join("; ")}`,
    );
    return;
  }
  line(
    "Versions",
    `${SDK_PACKAGES.slice(0, -1).join(", ")} and ${SDK_PACKAGES.at(-1)} are all ${sdk.version}; internal ranges match.`,
  );
}

/**
 * @param {object} input
 * @param {Facts} input.facts
 * @param {boolean} input.prepared
 * @param {(label: string, text: string) => void} input.line
 * @param {(label: string, text: string) => void} input.blocker
 */
function privateLines({ facts, prepared, line, blocker }) {
  const names = facts.privatePackages.map(short).join(", ");
  if (facts.privatePackages.length === 0) {
    line("Private flags", "none of the SDK packages is private.");
    return;
  }
  if (prepared) {
    blocker(
      "Private flags",
      `${names} still private. npm skips a private package, so nothing would publish. The rc.1 Release pull request removes \`private\` and changes each package README's Status line in the same pull request.`,
    );
    return;
  }
  line(
    "Private flags",
    `${names} private, as expected until the rc.1 Release pull request removes it (with each package README's Status line).`,
  );
}

/**
 * The READMEs ship inside the tarballs, so a link that does not resolve
 * cannot be repaired after the release.
 *
 * @param {object} input
 * @param {Facts} input.facts
 * @param {(label: string, text: string) => void} input.line
 * @param {(label: string, text: string) => void} input.blocker
 */
function readmeLinkLines({ facts, line, blocker }) {
  const findings = facts.readmeLinks;
  if (findings.length === 0) {
    line(
      "README links",
      "every link in the package READMEs resolves against the working tree.",
    );
    return;
  }
  blocker(
    "README links",
    `${findings.length} do not resolve: ${findings
      .map(
        ({ file, line: lineNumber, target, reason }) =>
          `${file}:${lineNumber}: ${target} (${reason})`,
      )
      .join(
        "; ",
      )}. Published READMEs cannot be changed, so fix them before the release.`,
  );
}

/**
 * @param {object} input
 * @param {Facts} input.facts
 * @param {(label: string, text: string) => void} input.line
 * @param {(label: string, text: string) => void} input.blocker
 */
function notesLines({ facts, line, blocker }) {
  const version = facts.sdk.version;
  if (!facts.changelog.hasSection) {
    blocker("Notes", `CHANGELOG.md has no section for ${version}.`);
    return;
  }
  if (facts.changelog.findings.length > 0) {
    blocker(
      "Notes",
      `CHANGELOG.md fails the notes check: ${facts.changelog.findings.join("; ")}`,
    );
    return;
  }
  line(
    "Notes",
    `CHANGELOG.md has a section for ${version} and passes the notes check.`,
  );
}

/**
 * @param {object} input
 * @param {Facts} input.facts
 * @param {(label: string, text: string) => void} input.line
 * @param {(label: string, text: string) => void} input.blocker
 */
function tagLines({ facts, line, blocker }) {
  const tag = `v${facts.sdk.version}`;
  if (facts.tags.includes(tag) && facts.releasedAsTagged) {
    line(
      "Tag",
      `${tag} is already released; the next release needs a new version.`,
    );
    return;
  }
  if (facts.tags.includes(tag)) {
    blocker(
      "Tag",
      `${tag} is already tagged, so this version is already released. The next release needs a new version.`,
    );
    return;
  }
  line("Tag", `${tag} is not tagged yet.`);
}

/**
 * @param {object} input
 * @param {Facts} input.facts
 * @param {(label: string, text: string) => void} input.line
 * @param {(label: string, text: string) => void} input.blocker
 */
function tarballLines({ facts, line, blocker }) {
  if (facts.tarballs === null) {
    line("Tarballs", "not checked.");
    return;
  }
  const problems = facts.tarballs.flatMap((entry) =>
    entry.problems.map((problem) => `${entry.name}: ${problem}`),
  );
  if (problems.length > 0) {
    blocker("Tarballs", problems.join("; "));
    return;
  }
  const sizes = facts.tarballs
    .map((entry) => `${short(entry.name)} ${kilobytes(entry.size)}`)
    .join(", ");
  line(
    "Tarballs",
    `${facts.tarballs.length} packed, contents as expected (${sizes}).`,
  );
}

/**
 * @param {object} input
 * @param {Facts} input.facts
 * @param {(label: string, text: string) => void} input.line
 * @returns {"unknown" | "none" | "some" | "all"} What the registry holds.
 */
function registryLines({ facts, line }) {
  if (facts.registry === null) {
    line(
      "npm",
      "the registry could not be read (offline, or it did not answer).",
    );
    return "unknown";
  }
  const present = SDK_NAMES.filter((name) => facts.registry?.[name]?.exists);
  if (present.length === 0) {
    line(
      "npm",
      `none of the SDK packages is on npm yet, so the first upload is by hand (${GUIDE}, maintainer steps).`,
    );
    return "none";
  }
  if (present.length < SDK_NAMES.length) {
    const absent = SDK_NAMES.filter((name) => !present.includes(name));
    line(
      "npm",
      `on npm: ${present.join(", ")}; not on npm yet: ${absent.join(", ")}. The npm job publishes by package, so it publishes what npm has and then fails naming the rest, which are uploaded by hand (${GUIDE}).`,
    );
    return "some";
  }
  const latest = SDK_NAMES.map((name) => {
    const answer = facts.registry?.[name];
    const provenance =
      answer?.provenance === true ? "with provenance" : "no provenance";
    return `${short(name)} ${answer?.latest ?? "unknown"} (${provenance})`;
  }).join(", ");
  line("npm", `all the SDK packages exist; latest: ${latest}.`);
  return "all";
}

/**
 * @param {object} input
 * @param {Facts} input.facts
 * @param {(label: string, text: string) => void} input.line
 * @param {(label: string, text: string) => void} input.blocker
 */
function environmentLines({ facts, line, blocker }) {
  const { state, detail } = facts.environment;
  if (state === "ok") {
    line("npm environment", "exists, and deployments are limited to main.");
  } else if (state === "missing") {
    blocker(
      "npm environment",
      `does not exist. GitHub creates a missing environment with no protection when a workflow first names it, so create it with Selected branches: main before the first rehearsal (${GUIDE}, maintainer steps).`,
    );
  } else if (state === "unprotected") {
    blocker(
      "npm environment",
      `is not limited to main (${detail ?? "its branch policy is not a single main entry"}). Set Deployment branches and tags to Selected branches and tags with main only (${GUIDE}).`,
    );
  } else {
    line(
      "npm environment",
      "could not be checked (no network, no gh, or no permission); check Settings, Environments on GitHub.",
    );
  }
}

/**
 * Whether a merge of a Release pull request may publish from CI: the `npm`
 * job publishes each package npm already has, so it does once any is there,
 * and when the registry could not be read it cannot be ruled out.
 *
 * @param {"unknown" | "none" | "some" | "all"} registry What the registry holds.
 * @returns {boolean}
 */
function publishes(registry) {
  return registry !== "none";
}

/**
 * @param {object} input
 * @param {Facts} input.facts
 * @param {"unknown" | "none" | "some" | "all"} input.registry What the registry holds.
 * @param {(label: string, text: string) => void} input.line
 * @param {(label: string, text: string) => void} input.blocker
 */
function reviewerLines({ facts, registry, line, blocker }) {
  if (facts.reviewers === "present") {
    line(
      "npm environment reviewers",
      "a required reviewer approves each deployment.",
    );
  } else if (facts.reviewers === "none" && publishes(registry)) {
    blocker(
      "npm environment reviewers",
      `no required reviewer, and ${registry === "unknown" ? "the registry could not be read" : "some packages are already on npm"}, so a merge of a Release pull request publishes without a second approval. Add a required reviewer to the npm environment first (${GUIDE}, maintainer steps).`,
    );
  } else if (facts.reviewers === "none") {
    line("npm environment reviewers", "none: nobody approves a deployment.");
  } else {
    line(
      "npm environment reviewers",
      "could not be checked (no network, no gh, or no permission); check Settings, Environments on GitHub.",
    );
  }
  if (facts.adminBypass === true) {
    line("npm environment admin bypass", ADMIN_BYPASS_TEXT);
  }
}

/** What it means that administrators can bypass the `npm` environment's protection rules. */
const ADMIN_BYPASS_TEXT =
  "repository administrators can bypass its protection rules (can_admins_bypass), so the reviewer gate does not hold against an administrator's session, including an agent working with that session. Turning it off closes that for administrators too.";

/**
 * The sentences for "Left for you" about the reviewer rule and administrator
 * bypass. Nobody to approve is a blocker, and so a sentence of its own, only
 * when a merge would publish; otherwise it is a warning.
 *
 * @param {object} input
 * @param {Facts} input.facts
 * @param {"unknown" | "none" | "some" | "all"} input.registry What the registry holds.
 * @param {string[]} input.warnings Receives each warning.
 * @returns {string[]} The sentences, or none.
 */
function reviewerWarning({ facts, registry, warnings }) {
  /** @type {string[]} */
  const sentences = [];
  if (facts.reviewers === "unknown") {
    sentences.push(
      `Could not check whether the npm environment has a required reviewer; check Settings, Environments on GitHub (${GUIDE}).`,
    );
  } else if (facts.reviewers === "none" && !publishes(registry)) {
    const text =
      "the npm environment has no required reviewer: a merge of a Release pull request publishes without a second approval.";
    warnings.push(text);
    sentences.push(
      `Warning: ${text} Add a required reviewer first (${GUIDE}).`,
    );
  }
  if (facts.adminBypass === true) {
    const text = `the npm environment's ${ADMIN_BYPASS_TEXT}`;
    warnings.push(text);
    sentences.push(`Warning: ${text}`);
  }
  return sentences;
}

/**
 * @param {object} input
 * @param {Facts} input.facts
 * @param {string[]} input.warnings Receives each warning.
 * @returns {string[]} The report lines for the warnings.
 */
function credentialLines({ facts, warnings }) {
  /** @type {string[]} */
  const before = [];
  const advice = `A session is a separate path around the GitHub gate: a hand upload never meets the npm environment's reviewer. Only the per-package two-factor setting on the registry (with tokens disallowed) and the agents' deny lists hold it back ("Keeping agents from publishing" in the agents guide). Sign out after a hand upload (${GUIDE}).`;
  if (facts.signedIn) {
    const text = `npm is signed in on this machine. ${advice}`;
    warnings.push(text);
    before.push(`  Warning: ${text}`);
  }
  if (facts.tokenInEnvironment) {
    const text = `a registry token is set in the environment. ${advice}`;
    warnings.push(text);
    before.push(`  Warning: ${text}`);
  }
  return before;
}

/**
 * What the session's GitHub identity means for the gate: a warning, never a
 * blocker, when it has administrator access.
 *
 * @param {object} input
 * @param {Facts} input.facts
 * @param {string[]} input.warnings Receives each warning.
 * @returns {string[]} The report lines for the identity.
 */
function identityLines({ facts, warnings }) {
  if (facts.identity === "administrator") {
    const text =
      "administrator access in this session, so the agent's own rules and the deny lists are the guard for the npm environment's deployment. This is expected, not a stop, when agents run under the maintainer's own login.";
    warnings.push(text);
    return [
      `  Warning: GitHub identity: ${text} (${GUIDE}, "Keeping agents from publishing")`,
    ];
  }
  if (facts.identity === "limited") {
    return ["  GitHub identity: no administrator access in this session."];
  }
  return [
    "  GitHub identity: could not be checked (gh is missing, signed out or gave an unclear answer); check which login agents run under.",
  ];
}

/**
 * @param {object} input
 * @param {string[]} input.blockers
 * @param {boolean} input.prepared
 * @param {string | null} input.released The version, when it is already released and nothing has changed since (between releases), otherwise null.
 * @param {"unknown" | "none" | "some" | "all"} input.registry
 * @returns {string}
 */
function leftForYou({ blockers, prepared, released, registry }) {
  if (blockers.length > 0) {
    return "Fix the problems above first.";
  }
  if (released) {
    return `nothing yet. v${released} is already released. An agent runs the release skill for the next version: plan, notes, apply, then opens the Release pull request.`;
  }
  if (!prepared) {
    return "nothing yet. An agent runs the release skill: plan, notes, apply, then opens the Release pull request.";
  }
  if (registry === "none") {
    return "merge the Release pull request, then publish the tarballs from the GitHub Release by hand, because none is on npm yet.";
  }
  if (registry === "some") {
    return `merge the Release pull request, then approve the deployment of the npm environment in GitHub; the workflow publishes the packages npm has and then fails naming the ones it does not. Upload those by hand from the GitHub Release, signed in with two-factor authentication, set each one's package setting to require two-factor authentication and disallow tokens, then use Re-run failed jobs, and link their trusted publishers when the next Release pull request is ready (${GUIDE}).`;
  }
  if (registry === "all") {
    return "merge the Release pull request, then approve the deployment of the npm environment in GitHub; the workflow publishes the packages.";
  }
  return "merge the Release pull request, then check on npmjs.com what was published.";
}

/**
 * Reads the answers of the GitHub API about the `npm` environment and its
 * deployment branch policies.
 *
 * @param {{ ok: boolean, stdout: string, stderr: string }} environment The answer for the environment.
 * @param {{ ok: boolean, stdout: string, stderr: string }} policies The answer for its branch policies.
 * @returns {Facts["environment"]}
 */
export function parseEnvironment(environment, policies) {
  if (!environment.ok) {
    return /404|Not Found/.test(environment.stderr)
      ? { state: "missing" }
      : { state: "unknown" };
  }
  let data;
  try {
    data = JSON.parse(environment.stdout);
  } catch {
    return { state: "unknown" };
  }
  const policy = data.deployment_branch_policy;
  if (policy === null || policy === undefined) {
    return { state: "unprotected", detail: "it allows every branch" };
  }
  if (policy.custom_branch_policies !== true) {
    return {
      state: "unprotected",
      detail: "it allows every protected branch, not main alone",
    };
  }
  if (!policies.ok) {
    return { state: "unknown" };
  }
  let list;
  try {
    list = JSON.parse(policies.stdout).branch_policies ?? [];
  } catch {
    return { state: "unknown" };
  }
  const onlyMain =
    list.length === 1 && list[0].name === "main" && list[0].type === "branch";
  return onlyMain
    ? { state: "ok" }
    : {
        state: "unprotected",
        detail: `its branch policies are ${list.map((/** @type {{ name: string }} */ entry) => entry.name).join(", ") || "empty"}`,
      };
}

/**
 * Reads whether the `npm` environment requires a reviewer, from the GitHub
 * API's answer for the environment (its `protection_rules`).
 *
 * @param {{ ok: boolean, stdout: string, stderr: string }} environment The answer for the environment.
 * @returns {Facts["reviewers"]}
 */
export function parseReviewers(environment) {
  if (!environment.ok) {
    return "unknown";
  }
  let rules;
  try {
    rules = JSON.parse(environment.stdout).protection_rules ?? [];
  } catch {
    return "unknown";
  }
  if (!Array.isArray(rules)) {
    return "unknown";
  }
  const named = rules.some(
    (/** @type {{ type?: string, reviewers?: unknown[] }} */ rule) =>
      rule.type === "required_reviewers" &&
      Array.isArray(rule.reviewers) &&
      rule.reviewers.length > 0,
  );
  return named ? "present" : "none";
}

/**
 * Reads whether repository administrators can bypass the `npm` environment's
 * protection rules, from the GitHub API's answer for the environment.
 *
 * @param {{ ok: boolean, stdout: string, stderr: string }} environment The answer for the environment.
 * @returns {boolean | null} Null when the answer cannot be read or does not say.
 */
export function parseAdminBypass(environment) {
  if (!environment.ok) {
    return null;
  }
  try {
    const value = JSON.parse(environment.stdout).can_admins_bypass;
    return typeof value === "boolean" ? value : null;
  } catch {
    return null;
  }
}

/**
 * Reads which kind of GitHub identity the session has, from the answer for
 * `repos/<owner>/<repo>/branches/main/protection`. Reading branch protection
 * needs administrator access, so an answer means an administrator login, and
 * a refusal for lack of permission means a limited one.
 *
 * @param {{ ok: boolean, stdout: string, stderr: string }} answer
 * @returns {"administrator" | "limited" | "unknown"} Unknown when gh is missing or signed out, or the answer is not one of those.
 */
export function parseIdentity(answer) {
  if (answer.ok || /Branch not protected/i.test(answer.stderr)) {
    return "administrator";
  }
  if (/Resource not accessible|Must have admin rights/i.test(answer.stderr)) {
    return "limited";
  }
  return "unknown";
}

/**
 * Asks GitHub, as the session's identity, for the branch protection of `main`,
 * and reads the answer with `parseIdentity`.
 *
 * @param {string} root
 * @param {typeof run} [runCommand] Runs a program; replaced in tests.
 * @returns {"administrator" | "limited" | "unknown"}
 */
export function readIdentity(root, runCommand = run) {
  return parseIdentity(
    runCommand(
      "gh",
      ["api", `repos/${REPOSITORY}/branches/main/protection`],
      root,
    ),
  );
}

/**
 * Reads what `npm view <name> --json` says about one package.
 *
 * @param {{ status: number | null, stdout: string, stderr: string }} result
 * @returns {RegistryAnswer | null} Null when the registry did not give a usable answer.
 */
export function parseRegistryAnswer(result) {
  if (result.status !== 0) {
    return isNotFound(result.stderr) ? { exists: false } : null;
  }
  try {
    const data = JSON.parse(result.stdout);
    return {
      exists: true,
      latest: String(data.version),
      provenance:
        data.dist?.attestations?.provenance?.predicateType === SLSA_PROVENANCE,
    };
  } catch {
    return null;
  }
}

/**
 * @param {string} root
 * @param {string | null} version The shared version, null when they differ.
 * @returns {Facts["changelog"]}
 */
function readChangelog(root, version) {
  const file = path.join(root, "CHANGELOG.md");
  if (!existsSync(file)) {
    return { hasSection: false, findings: [] };
  }
  const text = readFileSync(file, "utf8");
  const history = isShallowClone(root) === false;
  const findings = checkChangelog(text, {
    subjectsFor: history ? subjectsSincePreviousTag(root) : undefined,
  }).map((finding) => `CHANGELOG.md:${finding.line}: ${finding.message}`);
  return {
    hasSection: version !== null && extractNotes(text, version) !== null,
    findings,
  };
}

/**
 * Whether the checkout is in the state between releases: the current version
 * is tagged, the tag is an ancestor of HEAD, and CHANGELOG.md has not changed
 * since it, committed or not (the working tree is compared). A Release branch
 * changes CHANGELOG.md, so a tagged version there
 * is still a problem.
 *
 * @param {object} input
 * @param {string} input.root
 * @param {string | null} input.version The shared version, null when they differ.
 * @param {string[]} input.tags The release tags.
 * @param {(args: string[], cwd: string) => { ok: boolean }} [input.runGit] Runs `git`; replaced in tests.
 * @returns {boolean}
 */
export function readReleasedAsTagged({ root, version, tags, runGit = git }) {
  const tag = `v${version}`;
  if (version === null || !tags.includes(tag)) {
    return false;
  }
  return (
    runGit(["merge-base", "--is-ancestor", tag, "HEAD"], root).ok &&
    runGit(["diff", "--quiet", tag, "--", "CHANGELOG.md"], root).ok
  );
}

/**
 * @param {string} root
 * @returns {Facts}
 */
function readFacts(root) {
  const sdk = readSdkState(root);
  const manifests = readWorkspaceManifests(root);
  const privatePackages = manifests
    .filter(
      ({ manifest }) =>
        SDK_NAMES.includes(manifest.name) && manifest.private === true,
    )
    .map(({ manifest }) => String(manifest.name));
  const prepared = sdk.consistent && sdk.version !== UNRELEASED_VERSION;

  const answers = SDK_NAMES.map((name) => [
    name,
    parseRegistryAnswer(
      runNpm(["view", name, "--json", ...REGISTRY_READ_FLAGS], { cwd: root }),
    ),
  ]);
  const registry = answers.some(([, answer]) => answer === null)
    ? null
    : Object.fromEntries(answers);

  const environment = run(
    "gh",
    ["api", `repos/${REPOSITORY}/environments/npm`],
    root,
  );
  const tags = git(["tag", "--list", "v*"], root)
    .stdout.split(/\r?\n/)
    .filter(Boolean);
  return {
    sdk,
    privatePackages,
    readmeLinks: readmeLinks(root),
    changelog: readChangelog(root, sdk.version),
    tags,
    releasedAsTagged: readReleasedAsTagged({
      root,
      version: sdk.version,
      tags,
    }),
    tarballs: prepared ? packResults(root) : null,
    registry,
    environment: parseEnvironment(
      environment,
      run(
        "gh",
        [
          "api",
          `repos/${REPOSITORY}/environments/npm/deployment-branch-policies`,
        ],
        root,
      ),
    ),
    reviewers: parseReviewers(environment),
    adminBypass: parseAdminBypass(environment),
    identity: readIdentity(root),
    signedIn: runNpm(["whoami"], { cwd: root }).status === 0,
    tokenInEnvironment: ["NPM_TOKEN", "NODE_AUTH_TOKEN"].some(
      (name) => (process.env[name] ?? "") !== "",
    ),
  };
}

if (isEntryPoint(import.meta.url)) {
  try {
    const { lines, blockers } = buildReport(readFacts(ROOT));
    console.log(lines.join("\n"));
    process.exitCode = blockers.length > 0 ? 1 : 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 2;
  }
}
