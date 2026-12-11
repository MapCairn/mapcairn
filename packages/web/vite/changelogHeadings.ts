// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

/** The import the product page's release facts make: the changelog as text. */
const CHANGELOG_RAW_IMPORT = /[\\/]CHANGELOG\.md\?raw$/;

/** A section heading of the changelog: two hashes, not three. */
const SECTION_HEADING = /^## .+$/gm;

/**
 * Only the section headings of a changelog, one on each line. The release
 * facts read the newest stable release from them, so the notes under each
 * heading, which grow with every release, are not needed.
 */
export function headingsOf(changelog: string): string {
  return `${(changelog.match(SECTION_HEADING) ?? []).join("\n")}\n`;
}

/**
 * Answers the changelog's `?raw` import in the Worker's environment with its
 * section headings alone, so the notes of every release stay out of the
 * bundle (`workerBundle.test.ts`). The page's text is the same: the product
 * page shows the version and date from the heading, and nothing else.
 */
export function changelogHeadings(): Plugin {
  return {
    name: "mapcairn:changelog-headings",
    enforce: "pre",
    applyToEnvironment: (environment) => environment.name === "ssr",
    load(id) {
      if (!CHANGELOG_RAW_IMPORT.test(id)) {
        return undefined;
      }
      const file = id.slice(0, -"?raw".length);
      this.addWatchFile(file);
      return `export default ${JSON.stringify(headingsOf(readFileSync(file, "utf8")))};`;
    },
  };
}
