// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Runs dependency-cruiser and fails if it found violations or if it cruised no
 * modules for a package. Without a TypeScript parser it reports success on zero
 * modules, which would silently switch the architecture rules off.
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { BUILT_SDK_PACKAGES } from "./sdkPackages.mjs";

/**
 * `examples/browser` is a plain page with no `src`: its script imports files
 * copied beside it, not packages, and nothing in it can break a layer rule.
 * `examples/typings` has no `src` either: it holds type declarations that name
 * `@mapcairn/sdk` and a framework, and no module that runs. `examples/blazor`
 * is a .NET app: its only JavaScript is browser modules and a script that
 * copies the SDK's files, and it imports no package.
 */
const PLAIN_PAGES = ["browser", "typings", "blazor"];

/** Every other example app, so a new one is cruised without editing this list. */
const examples = readdirSync("examples", { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !PLAIN_PAGES.includes(entry.name))
  .map((entry) => `examples/${entry.name}/src`);

/** The documentation site's code folders. */
const sites = ["src", "plugins", "scripts"].map((name) => `sites/docs/${name}`);

/** Every directory cruised; each must yield at least one module. */
const roots = [
  ...[...BUILT_SDK_PACKAGES, "web"].map((name) => `packages/${name}/src`),
  ...examples,
  ...sites,
];

const result = spawnSync(
  process.execPath,
  [
    "node_modules/dependency-cruiser/bin/dependency-cruiser.mjs",
    ...roots,
    "--config",
    ".dependency-cruiser.cjs",
    "--output-type",
    "json",
  ],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
);

let report;
try {
  report = JSON.parse(result.stdout);
} catch {
  process.stderr.write(`${result.stdout}\n${result.stderr}\n`);
  process.stderr.write("dependency-cruiser did not produce a report.\n");
  process.exit(1);
}

const errors = [];
for (const root of roots) {
  const count = report.modules.filter((module) =>
    module.source.startsWith(root),
  ).length;
  if (count === 0) {
    errors.push(
      `No modules were cruised for ${root}. Check that a TypeScript parser (@swc/core) is installed.`,
    );
  }
}

for (const violation of report.summary.violations) {
  errors.push(
    `${violation.rule.name}: ${violation.from}${violation.to === violation.from ? "" : ` -> ${violation.to}`}`,
  );
}

if (errors.length > 0) {
  process.stderr.write(`${errors.join("\n")}\n`);
  process.exit(1);
}

process.stdout.write(
  `dependency-cruiser: ${report.summary.totalCruised} modules, ${report.summary.totalDependenciesCruised} dependencies, no violations\n`,
);
