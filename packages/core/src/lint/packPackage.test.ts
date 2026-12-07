// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  runNpm,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/npm.mjs";
import {
  packResultsFromTarballs,
  packTarballs,
  readTarballFile,
  sourceConditionProblems,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/packCheck.mjs";
import {
  packedManifest,
  packPackage,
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

const REPO = path.resolve(__dirname, "../../../..");

/**
 * A package folder. By default it holds the condition, as the repository's
 * packages do; `withCondition: false` leaves it out. It is laid out as the
 * repository lays out a package, in `parent` when one is given.
 */
function scratchPackage({
  name = "scratch",
  parent = temporaryFolder(),
  withCondition = true,
}: {
  name?: string;
  parent?: string;
  withCondition?: boolean;
} = {}): {
  folder: string;
  manifestText: string;
} {
  const folder = path.join(parent, name);
  mkdirSync(folder, { recursive: true });
  const exportsField = withCondition
    ? SOURCE_EXPORTS
    : packedManifest({ exports: SOURCE_EXPORTS }).exports;
  const manifestText = `${JSON.stringify(
    {
      name: `@mapcairn/${name}`,
      version: "1.2.3",
      exports: exportsField,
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

describe("packedManifest", () => {
  it("drops the source condition from every entry and keeps the others in order", () => {
    const published = packedManifest({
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
    packedManifest(manifest);
    expect(manifest.exports).toEqual(SOURCE_EXPORTS);
  });

  it("reaches a condition nested inside another", () => {
    expect(
      packedManifest({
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
    expect(packedManifest({ name: "x" })).toEqual({ name: "x" });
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

  it("packs exactly what npm packs, byte for byte, for a package with no condition", () => {
    const { folder } = scratchPackage({ withCondition: false });
    chmodSync(path.join(folder, "dist", "index.js"), 0o755);
    // npm leaves a symlink out of a tarball, so a copy has nothing to follow.
    symlinkSync("index.js", path.join(folder, "dist", "link.js"));
    const plain = temporaryFolder();
    const ours = temporaryFolder();
    const result = runNpm(
      ["pack", "--ignore-scripts", "--pack-destination", plain],
      { cwd: folder },
    );
    expect(result.status).toBe(0);
    const name = packPackage(folder, ours);
    expect(readdirSync(plain)).toEqual([name]);
    expect(readTarballFile(path.join(ours, name), "dist/link.js")).toBe(
      undefined,
    );
    expect(
      readFileSync(path.join(plain, name)).equals(
        readFileSync(path.join(ours, name)),
      ),
    ).toBe(true);
  });

  it("fails when the folder cannot be packed", () => {
    expect(() =>
      packPackage(path.join(temporaryFolder(), "missing"), temporaryFolder()),
    ).toThrow(/npm pack failed/);
  });
});

describe("packTarballs", { timeout: PACK_TIMEOUT }, () => {
  it("packs every SDK package with no source condition in its manifest", () => {
    const root = temporaryFolder();
    for (const name of SDK_PACKAGES) {
      scratchPackage({ name, parent: path.join(root, "packages") });
    }
    const destination = temporaryFolder();
    const tarballs = packTarballs(destination, root);
    expect(Object.keys(tarballs)).toEqual([...SDK_PACKAGES]);
    for (const file of Object.values<string>(tarballs)) {
      const manifest = readTarballFile(
        path.join(destination, file),
        "package.json",
      );
      expect(manifest).not.toContain("@mapcairn/source");
    }
  });
});

describe("tarballs.mjs pack", { timeout: PACK_TIMEOUT * 2 }, () => {
  it("packs the repository's packages with no source condition in their manifests", () => {
    const destination = temporaryFolder();
    const result = spawnSync(
      process.execPath,
      [path.join(REPO, "scripts/release/tarballs.mjs"), "pack", destination],
      { encoding: "utf8" },
    );
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const files = readdirSync(destination);
    expect(files).toHaveLength(SDK_PACKAGES.length);
    for (const file of files) {
      expect(
        readTarballFile(path.join(destination, file), "package.json"),
      ).not.toContain("@mapcairn/source");
    }
  });
});

describe("packResultsFromTarballs", { timeout: PACK_TIMEOUT }, () => {
  it("reports a tarball whose manifest keeps the source condition", () => {
    const folder = temporaryFolder();
    for (const name of SDK_PACKAGES) {
      const { folder: packageFolder } = scratchPackage({ name });
      const result = runNpm(
        ["pack", "--ignore-scripts", "--pack-destination", folder],
        { cwd: packageFolder },
      );
      expect(result.status).toBe(0);
    }
    const results = packResultsFromTarballs(folder, temporaryFolder());
    expect(results).toHaveLength(SDK_PACKAGES.length);
    for (const result of results) {
      expect(result.problems).toContain(
        'exports["."]: names the @mapcairn/source condition, whose files a tarball does not hold',
      );
    }
  });
});

describe("sourceConditionProblems", () => {
  it("is empty for a manifest without the condition", () => {
    expect(
      sourceConditionProblems(packedManifest({ exports: SOURCE_EXPORTS })),
    ).toEqual([]);
  });

  it("names each export that still carries it", () => {
    expect(sourceConditionProblems({ exports: SOURCE_EXPORTS })).toEqual([
      'exports["."]: names the @mapcairn/source condition, whose files a tarball does not hold',
    ]);
  });

  it("also names the condition in a field the pack does not rewrite", () => {
    expect(
      sourceConditionProblems({
        imports: { "#a": { "@mapcairn/source": "./src/a.ts" } },
      }),
    ).toEqual([
      "package.json outside exports: names the @mapcairn/source condition, whose files a tarball does not hold",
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
      expect(sourceConditionProblems(packedManifest(manifest))).toEqual([]);
    }
  });
});
