// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  isPackageLicenceAllowed,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/sdkLicences.mjs";

const REPO = path.resolve(__dirname, "../../../..");
const THEME = path.join(REPO, "packages/theme");
const FONT_PACKAGE = "@fontsource-variable/ibm-plex-sans";

/** The folder of the font package the reference site installs. */
function fontPackageFolder(): string {
  const manifest = createRequire(
    path.join(REPO, "packages/web/package.json"),
  ).resolve(`${FONT_PACKAGE}/package.json`);
  return path.dirname(manifest);
}

const read = (file: string) => readFileSync(file);

describe("the IBM Plex Sans files in the theme package", () => {
  const upstream = fontPackageFolder();

  it.each([
    "ibm-plex-sans-latin-wght-normal.woff2",
    "ibm-plex-sans-latin-ext-wght-normal.woff2",
  ])("holds %s byte for byte as the font package does", (file) => {
    expect(
      read(path.join(THEME, "fonts", file)).equals(
        read(path.join(upstream, "files", file)),
      ),
    ).toBe(true);
  });

  it("carries the licence text of the font package, which names the copyright", () => {
    const licence = read(path.join(THEME, "fonts/OFL.txt"));
    expect(licence.equals(read(path.join(upstream, "LICENSE")))).toBe(true);
    expect(licence.toString()).toContain("SIL OPEN FONT LICENSE Version 1.1");
    expect(licence.toString()).toContain("Copyright 2019 IBM Corp.");
  });

  it("is allowed in the SDK licence list for that package alone, under its own licence", () => {
    const allowlist = JSON.parse(
      read(path.join(REPO, "scripts/sdkLicences.allowlist.json")).toString(),
    );
    const manifest = JSON.parse(
      read(path.join(upstream, "package.json")).toString(),
    );
    expect(manifest.license).toBe("OFL-1.1");
    expect(isPackageLicenceAllowed(FONT_PACKAGE, "OFL-1.1", allowlist)).toBe(
      true,
    );
    expect(isPackageLicenceAllowed("other-font", "OFL-1.1", allowlist)).toBe(
      false,
    );
    expect(allowlist.licences["OFL-1.1"]).toBeUndefined();
    expect(allowlist.packages[FONT_PACKAGE].reason).not.toBe("");
  });
});

describe("fonts.css in the theme package", () => {
  const css = read(path.join(THEME, "fonts.css")).toString();

  it("points every face at a file beside it", () => {
    const files = [...css.matchAll(/url\("\.\/([^"]+)"\)/g)].map(
      (match) => match[1] ?? "",
    );
    expect(files).toHaveLength(2);
    for (const file of files) {
      expect(existsSync(path.join(THEME, file))).toBe(true);
    }
  });

  it("declares the family the tokens name, only for the weights the interface uses", () => {
    const tokens = readFileSync(path.join(THEME, "src/tokenValues.ts"), "utf8");
    expect(tokens).toContain('"IBM Plex Sans Variable"');
    expect(css.match(/font-family: "IBM Plex Sans Variable";/g)).toHaveLength(
      2,
    );
    expect(css.match(/font-weight: 400 600;/g)).toHaveLength(2);
    expect(css.match(/font-display: swap;/g)).toHaveLength(2);
  });

  it("is not imported by the token stylesheet, so a page that does not opt in loads no font", () => {
    expect(
      readFileSync(path.join(THEME, "src/tokens.css.ts"), "utf8"),
    ).not.toContain("fonts.css");
  });
});
