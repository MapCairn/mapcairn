// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Every link `@mapcairn/map` draws from an address a host or a definition
 * gives goes through `isSitePath` or `isWebAddress` (`ui/linkAddress.ts`), so a
 * `javascript:` or `data:` address, or `//other.example`, is never a live link.
 * A file that sets an `href` from a variable must either name one of them or be
 * on the list below with the reason its address is safe. A new link that skips
 * both fails here.
 */

const MAP_SOURCE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../map/src",
);

/** Files whose `href` is not an address a host writes, with why that is safe. */
const EXEMPT = new Map<string, string>([
  [
    "ui/SkipLink/SkipLink.tsx",
    "the address is `#` and the id of a region on the same page",
  ],
  [
    "layers/FeatureCard.tsx",
    "`safeLink` keeps only an `https` address, read from a feature's field",
  ],
]);

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(full);
    }
    return /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name)
      ? [full]
      : [];
  });
}

describe("the links the map draws from an address it was given", () => {
  const files = sourceFiles(MAP_SOURCE)
    .map((file) => ({
      name: path.relative(MAP_SOURCE, file).split(path.sep).join("/"),
      text: readFileSync(file, "utf8"),
    }))
    .filter(({ text }) => /\bhref=\{/.test(text));

  it("finds the links it is meant to guard", () => {
    const names = files.map(({ name }) => name);
    for (const expected of [
      "panels/SettingsSection/SettingsSection.tsx",
      "panels/HelpSection/HelpSection.tsx",
      "chrome/Attribution/Attribution.tsx",
    ]) {
      expect(names).toContain(expected);
    }
  });

  it.each(files.map(({ name, text }) => [name, text]))(
    "%s checks the address, or says why it need not",
    (name, text) => {
      const checked = /\b(isSitePath|isWebAddress)\(/.test(text as string);
      expect(
        checked || EXEMPT.has(name as string),
        `${name} draws a link from a variable and neither calls isSitePath or isWebAddress nor is exempt with a reason`,
      ).toBe(true);
    },
  );

  it("keeps each exemption pointing at a file that still draws a link", () => {
    const names = new Set(files.map(({ name }) => name));
    for (const exempt of EXEMPT.keys()) {
      expect(names.has(exempt), exempt).toBe(true);
    }
  });
});
