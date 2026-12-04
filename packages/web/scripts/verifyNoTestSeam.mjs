// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
// Proves the development-only code is absent from a production build: the
// browser test seam and the living style guide at /design.
//
// Usage, from packages/web after `cf build`:
//   node scripts/verifyNoTestSeam.mjs                   exits 1 if any marker is found
//   node scripts/verifyNoTestSeam.mjs --expect-present  exits 1 unless every string of every group is found (for the e2e build)
//
// `--root <dir>` searches <dir>/.cloudflare/output instead of this package's,
// which is how its test runs it.
//
// It searches the Build Output (.cloudflare/output: the Worker bundle and the
// static assets, whatever the output version) for each group's strings:
// - test seam: the marker in src/composition/testSeam.ts and the three window
//   properties it reads (the services, the scripted layer catalogue and the
//   sample languages);
// - design guide: the marker the style guide page renders
//   (src/designGuide/marker.ts), and the style guide's client entry, an asset
//   named `page-design-<hash>` (src/client/design.ts), which carries no marker
//   of its own.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const rootFlag = process.argv.indexOf("--root");
const root =
  rootFlag === -1
    ? join(dirname(fileURLToPath(import.meta.url)), "..")
    : (process.argv[rootFlag + 1] ?? ".");
const directories = [".cloudflare/output"];
const groups = [
  {
    name: "test seam",
    needles: [
      "MAPCAIRN_TEST_SEAM_MARKER",
      "__MAPCAIRN_TEST_SERVICES__",
      "__MAPCAIRN_TEST_CATALOGUE__",
      "__MAPCAIRN_TEST_LANGUAGES__",
    ],
  },
  {
    name: "design guide",
    needles: ["MAPCAIRN_DESIGN_GUIDE_MARKER"],
    fileNamePrefixes: ["page-design-"],
  },
];
const expectPresent = process.argv.includes("--expect-present");

function* walk(directory) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) {
      yield* walk(path);
    } else {
      yield path;
    }
  }
}

const missing = [];
/** Matches per group name, as `file: needle` lines. */
const found = new Map(groups.map((group) => [group.name, []]));
let filesChecked = 0;
for (const directory of directories) {
  const absolute = join(root, directory);
  try {
    statSync(absolute);
  } catch {
    missing.push(directory);
    continue;
  }
  for (const file of walk(absolute)) {
    filesChecked += 1;
    const text = readFileSync(file, "utf8");
    for (const group of groups) {
      for (const prefix of group.fileNamePrefixes ?? []) {
        if (basename(file).startsWith(prefix)) {
          found.get(group.name).push(`${relative(root, file)}: ${prefix}`);
        }
      }
      for (const needle of group.needles) {
        if (text.includes(needle)) {
          found.get(group.name).push(`${relative(root, file)}: ${needle}`);
        }
      }
    }
  }
}

if (missing.length > 0 || filesChecked === 0) {
  console.error(
    `Cannot verify: build output not found (${missing.join(", ") || "no files"}). Run the build first.`,
  );
  process.exit(2);
}

const report = (names) =>
  names.map((name) => `${name}:\n  ${found.get(name).join("\n  ")}`).join("\n");

if (expectPresent) {
  // Every needle of a group must be there, not just one of them, so a seam
  // that lost a part of itself fails too.
  const absent = groups.flatMap((group) =>
    [...group.needles, ...(group.fileNamePrefixes ?? [])]
      .filter(
        (needle) =>
          !found.get(group.name).some((line) => line.endsWith(`: ${needle}`)),
      )
      .map((needle) => `${group.name} (${needle})`),
  );
  if (absent.length > 0) {
    console.error(
      `Missing from ${filesChecked} build files, but this build should keep it: ${absent.join(", ")}.`,
    );
    process.exit(1);
  }
  console.log(
    `Present, as expected:\n${report(groups.map((group) => group.name))}`,
  );
} else {
  const leaked = groups
    .map((group) => group.name)
    .filter((name) => found.get(name).length > 0);
  if (leaked.length > 0) {
    console.error(`Leaked into the build:\n${report(leaked)}`);
    process.exit(1);
  }
  console.log(
    `The test seam and the design guide are absent from ${filesChecked} build files.`,
  );
}
