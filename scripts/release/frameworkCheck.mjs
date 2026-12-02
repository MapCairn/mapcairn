// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * Proves the `<mapcairn-map>` element works in an app on each framework the
 * project says it checks: for each entry of `FRAMEWORKS` it copies the example
 * (`examples/<name>`) out of the repository, installs it from the packed
 * tarballs with the framework's own packages, builds it with the framework's
 * own toolchain and draws it in Chromium under the strict policy
 * (`frameworkRun.mjs`). React and plain JavaScript are covered by the legs of
 * `consumerCheck.mjs` that `FRAMEWORK_CLAIM` names.
 *
 *   npm run consumer:frameworks
 *
 * Everything happens in a temporary folder outside the repository, which is
 * removed at the end. It installs from the registry, so it needs a network, and
 * the repository's `.npmrc` (the three-day minimum release age) is copied
 * there. Each framework installs at the version the root lockfile holds, which
 * this repository has already installed and tested.
 */
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isEntryPoint } from "../entryPoint.mjs";
import { install, runNode } from "./consumerCheck.mjs";
import {
  BROWSER_TIMEOUT,
  browserLegPlan,
  chromiumExecutable,
  playwrightAvailable,
} from "./consumerLegs.mjs";
import {
  FRAMEWORKS,
  frameworkManifest,
  isFrameworkAppFile,
} from "./frameworkLeg.mjs";
import { packTarballs } from "./packCheck.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

/** Milliseconds in a second, for the time a leg reports. */
const MILLISECONDS = 1000;

/**
 * The installed version of a package in an app, for the report.
 *
 * @param {string} app The installed app.
 * @param {string} name The package name.
 * @returns {string}
 */
function installedVersion(app, name) {
  const manifest = path.join(app, "node_modules", name, "package.json");
  return JSON.parse(readFileSync(manifest, "utf8")).version;
}

/**
 * Builds and draws one framework's example, as an app outside the repository.
 *
 * @param {{ root: string, tarballs: Record<string, string>, lock: Record<string, any>, umbrella: Record<string, any>, framework: import("./frameworkLeg.mjs").Framework, executable: string }} input
 * @returns {string[]} One line for each check.
 */
function checkFramework({
  root,
  tarballs,
  lock,
  umbrella,
  framework,
  executable,
}) {
  const started = Date.now();
  const source = path.join(REPO, framework.folder);
  const app = path.join(root, framework.name);
  cpSync(source, app, {
    recursive: true,
    filter: (file) =>
      isFrameworkAppFile(path.relative(source, file).split(path.sep).join("/")),
  });
  const example = JSON.parse(
    readFileSync(path.join(source, "package.json"), "utf8"),
  );
  writeFileSync(
    path.join(app, "package.json"),
    `${JSON.stringify(frameworkManifest({ example, folder: framework.folder, tarballs, lock, umbrella }), null, 2)}\n`,
  );
  copyFileSync(path.join(REPO, ".npmrc"), path.join(app, ".npmrc"));
  install(app, []);
  runNode(
    `${framework.name} build`,
    [path.join(app, "node_modules", framework.bin), ...framework.args],
    app,
  );
  const lines = JSON.parse(
    runNode(
      `draw the ${framework.name} page in Chromium`,
      [
        path.join(REPO, "scripts", "release", "frameworkRun.mjs"),
        path.join(app, framework.output),
        executable,
      ],
      app,
      BROWSER_TIMEOUT,
    ),
  );
  const seconds = Math.round((Date.now() - started) / MILLISECONDS);
  return [
    `${framework.name} ${installedVersion(app, framework.package)}: installed from the packed tarballs, built with its own toolchain and drawn in Chromium (${seconds} seconds)`,
    ...lines.map((line) => `${framework.name}, ${line}`),
  ];
}

/**
 * Runs the check for every framework in `FRAMEWORKS`.
 *
 * @returns {string[]} What was checked, and what was skipped and why.
 */
export function runFrameworkCheck() {
  const executable = chromiumExecutable(REPO);
  const plan = browserLegPlan({
    playwright: playwrightAvailable(REPO),
    executable,
  });
  if (plan.action === "fail") {
    throw new Error(plan.message);
  }
  if (plan.action === "skip") {
    return [plan.line];
  }
  const root = mkdtempSync(path.join(tmpdir(), "mapcairn-frameworks-"));
  if (realpathSync(root).startsWith(realpathSync(REPO) + path.sep)) {
    throw new Error("The temporary folder is inside the repository.");
  }
  try {
    const copies = path.join(root, "tarballs");
    mkdirSync(copies);
    const tarballs = packTarballs(copies);
    const lock = JSON.parse(
      readFileSync(path.join(REPO, "package-lock.json"), "utf8"),
    );
    const umbrella = JSON.parse(
      readFileSync(path.join(REPO, "packages", "sdk", "package.json"), "utf8"),
    );
    return FRAMEWORKS.flatMap((framework) =>
      checkFramework({
        root,
        tarballs,
        lock,
        umbrella,
        framework,
        executable: String(executable),
      }),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

if (isEntryPoint(import.meta.url)) {
  try {
    for (const line of runFrameworkCheck()) {
      console.log(line);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
