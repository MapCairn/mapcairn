// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { writeFileSync } from "node:fs";
import {
  generateFromFiles,
  SNAPSHOT_FILE,
  snapshotText,
} from "./generateRoadmap";

/** Saves fresh issue counts into the committed counts file, for a commit. */
async function main(): Promise<void> {
  const text = snapshotText(await generateFromFiles());
  if (text === null) {
    console.error("GitHub did not give fresh counts; the saved file is kept.");
    process.exitCode = 1;
    return;
  }
  writeFileSync(SNAPSHOT_FILE, text);
  console.log("Issue counts saved; commit sites/docs/roadmap-counts.json.");
}

void main();
