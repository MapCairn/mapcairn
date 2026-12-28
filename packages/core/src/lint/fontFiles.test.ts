// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";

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
      `packages/theme/fonts/${file} differs from ${FONT_PACKAGE}: the files are vendored, so copy them again from the installed package when its version changes, with its LICENSE as fonts/OFL.txt`,
    ).toBe(true);
  });

  it("carries the license text of the font package, which names the copyright", () => {
    const license = read(path.join(THEME, "fonts/OFL.txt"));
    expect(
      license.equals(read(path.join(upstream, "LICENSE"))),
      `packages/theme/fonts/OFL.txt differs from the LICENSE of ${FONT_PACKAGE}: copy it again when the package's version changes`,
    ).toBe(true);
    expect(license.toString()).toContain("SIL OPEN FONT LICENSE Version 1.1");
    expect(license.toString()).toContain(
      'Copyright © 2017 IBM Corp. with Reserved Font Name "Plex"',
    );
  });

  it("is still under the license the shipped text is", () => {
    const manifest = JSON.parse(
      read(path.join(upstream, "package.json")).toString(),
    );
    expect(manifest.license).toBe("OFL-1.1");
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

describe("the hosts that load the font", () => {
  const clientFolder = path.join(REPO, "packages/web/src/client");

  it("keep no copy of the declarations: the reference site's pages import the theme's stylesheet", () => {
    expect(
      existsSync(path.join(REPO, "packages/web/src/fonts/fonts.css")),
    ).toBe(false);
    for (const entry of ["design", "error", "map", "privacy", "product"]) {
      expect(
        readFileSync(path.join(clientFolder, `${entry}.ts`), "utf8"),
        entry,
      ).toContain('import "@mapcairn/theme/fonts.css";');
    }
  });

  it("serves the documentation site the same stylesheet", () => {
    expect(
      readFileSync(path.join(REPO, "sites/docs/src/css/fonts.css"), "utf8"),
    ).toContain('@import "@mapcairn/theme/fonts.css";');
  });
});
