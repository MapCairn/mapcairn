// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  readTarballFile,
  sourceConditionProblems,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/packCheck.mjs";
import {
  packPackage,
  publishedManifest,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/packPackage.mjs";
import {
  SDK_PACKAGES,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/sdkPackages.mjs";

const folders: string[] = [];

afterEach(() => {
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

function temporaryFolder(): string {
  const folder = mkdtempSync(path.join(tmpdir(), "mapcairn-pack-test-"));
  folders.push(folder);
  return folder;
}

const SOURCE_EXPORTS = {
  ".": {
    "@mapcairn/source": "./src/index.ts",
    types: "./dist/index.d.ts",
    default: "./dist/index.js",
  },
  "./styles.css": {
    types: "./dist/styles.css.d.ts",
    default: "./dist/styles.css",
  },
};

/** A package folder that holds the condition, as the repository's packages do. */
function scratchPackage(): { folder: string; manifestText: string } {
  const folder = temporaryFolder();
  const manifestText = `${JSON.stringify(
    {
      name: "@mapcairn/scratch",
      version: "1.2.3",
      exports: SOURCE_EXPORTS,
      files: ["dist", "!dist/.built"],
    },
    null,
    2,
  )}\n`;
  writeFileSync(path.join(folder, "package.json"), manifestText);
  writeFileSync(path.join(folder, "README.md"), "# Scratch\n");
  mkdirSync(path.join(folder, "src"));
  writeFileSync(path.join(folder, "src", "index.ts"), "export {};\n");
  mkdirSync(path.join(folder, "dist"));
  writeFileSync(path.join(folder, "dist", "index.js"), "export {};\n");
  writeFileSync(path.join(folder, "dist", ".built"), "stamp");
  return { folder, manifestText };
}

describe("publishedManifest", () => {
  it("drops the source condition from every entry and keeps the others in order", () => {
    const published = publishedManifest({
      name: "@mapcairn/scratch",
      exports: SOURCE_EXPORTS,
    });
    expect(published.exports).toEqual({
      ".": { types: "./dist/index.d.ts", default: "./dist/index.js" },
      "./styles.css": {
        types: "./dist/styles.css.d.ts",
        default: "./dist/styles.css",
      },
    });
    expect(Object.keys(published.exports["."])).toEqual(["types", "default"]);
  });

  it("leaves the manifest it was given as it was", () => {
    const manifest = { exports: structuredClone(SOURCE_EXPORTS) };
    publishedManifest(manifest);
    expect(manifest.exports).toEqual(SOURCE_EXPORTS);
  });

  it("reaches a condition nested inside another", () => {
    expect(
      publishedManifest({
        exports: {
          ".": {
            import: {
              "@mapcairn/source": "./src/a.ts",
              default: "./dist/a.js",
            },
          },
        },
      }).exports,
    ).toEqual({ ".": { import: { default: "./dist/a.js" } } });
  });

  it("passes a manifest with no exports through", () => {
    expect(publishedManifest({ name: "x" })).toEqual({ name: "x" });
  });
});

/** Each test runs npm, which takes a few seconds on a loaded machine. */
const PACK_TIMEOUT = 60_000;

describe("packPackage", { timeout: PACK_TIMEOUT }, () => {
  it("packs a tarball whose manifest has no source condition and the folder's files otherwise", () => {
    const { folder } = scratchPackage();
    const destination = temporaryFolder();
    const filename = packPackage(folder, destination);
    expect(filename).toBe("mapcairn-scratch-1.2.3.tgz");
    const tarball = path.join(destination, filename);
    const manifest = JSON.parse(readTarballFile(tarball, "package.json"));
    expect(JSON.stringify(manifest)).not.toContain("@mapcairn/source");
    expect(manifest.exports["."]).toEqual({
      types: "./dist/index.d.ts",
      default: "./dist/index.js",
    });
    expect(readTarballFile(tarball, "dist/index.js")).toBe("export {};\n");
    expect(readTarballFile(tarball, "README.md")).toBe("# Scratch\n");
    expect(readTarballFile(tarball, "dist/.built")).toBeUndefined();
    expect(readTarballFile(tarball, "src/index.ts")).toBeUndefined();
  });

  it("leaves the package folder untouched", () => {
    const { folder, manifestText } = scratchPackage();
    packPackage(folder, temporaryFolder());
    expect(readFileSync(path.join(folder, "package.json"), "utf8")).toBe(
      manifestText,
    );
  });

  it("packs the same bytes every time", () => {
    const { folder } = scratchPackage();
    const first = temporaryFolder();
    const second = temporaryFolder();
    const name = packPackage(folder, first);
    packPackage(folder, second);
    expect(
      readFileSync(path.join(first, name)).equals(
        readFileSync(path.join(second, name)),
      ),
    ).toBe(true);
  });

  it("fails when the folder cannot be packed", () => {
    expect(() =>
      packPackage(path.join(temporaryFolder(), "missing"), temporaryFolder()),
    ).toThrow(/npm pack failed/);
  });
});

describe("sourceConditionProblems", () => {
  it("is empty for a manifest without the condition", () => {
    expect(
      sourceConditionProblems(publishedManifest({ exports: SOURCE_EXPORTS })),
    ).toEqual([]);
  });

  it("names each export that still carries it", () => {
    expect(sourceConditionProblems({ exports: SOURCE_EXPORTS })).toEqual([
      'exports["."]: names the @mapcairn/source condition, whose files a tarball does not hold',
    ]);
  });

  it("is empty for a manifest with no exports", () => {
    expect(sourceConditionProblems({})).toEqual([]);
  });
});

describe("the packages in the repository", () => {
  it("each name the condition, so the published manifest is the one that drops it", () => {
    for (const name of SDK_PACKAGES) {
      const manifest = JSON.parse(
        readFileSync(
          path.join(__dirname, "../../..", name, "package.json"),
          "utf8",
        ),
      );
      expect(sourceConditionProblems(manifest).length).toBeGreaterThan(0);
      expect(sourceConditionProblems(publishedManifest(manifest))).toEqual([]);
    }
  });
});
