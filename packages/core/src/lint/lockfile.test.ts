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
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  lockedVersions,
  packagesFromPnpmLock,
  parsePnpmLock,
  readLockfile,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/lockfile.mjs";
import {
  writePnpmLock,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/lockfileFixture.mjs";
import {
  LOCKED_TOOLS,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/consumerCheck.mjs";
import {
  ALLOWLIST_FILE,
  checkSdkLicences,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/sdkLicences.mjs";
import {
  SDK_PACKAGES,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/sdkPackages.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

const GIT_SOURCE = "https://codeload.github.com/owner/repo/tar.gz/abc123";

const LOCK = `---
lockfileVersion: '9.0'

importers:

  .:
    packageManagerDependencies:
      pnpm:
        specifier: 12.0.0
        version: 12.0.0

packages:

  pnpm@12.0.0:
    resolution: {integrity: sha512-env}

snapshots:

  pnpm@12.0.0: {}

---
lockfileVersion: '9.0'

importers:

  .:
    devDependencies:
      left-pad:
        specifier: ^1.0.0
        version: 1.3.0
      '@mapcairn/core':
        specifier: workspace:*
        version: link:packages/core

  packages/core:
    dependencies:
      left-pad:
        specifier: ^1.0.0
        version: 1.3.0
      '@scope/dep':
        specifier: ^2.0.0
        version: 2.0.1(y@1.0.0)
      aliased:
        specifier: npm:real-name@4.5.6
        version: real-name@4.5.6
    devDependencies:
      '@mapcairn/theme':
        specifier: workspace:*
        version: link:../theme

  packages/theme: {}

packages:

  left-pad@1.3.0:
    resolution: {integrity: sha512-a}

  kept@0.9.0:
    resolution: {integrity: sha512-b}

  '@scope/dep@2.0.1':
    resolution: {integrity: sha512-c}
    peerDependencies:
      y: ^1
      z: ^1
    peerDependenciesMeta:
      z:
        optional: true

  '@scope/nested@3.0.0':
    resolution: {integrity: sha512-d}

  real-name@4.5.6:
    resolution: {integrity: sha512-e}

  from-git@${GIT_SOURCE}:
    resolution: {tarball: ${GIT_SOURCE}}
    version: 1.0.0

  y@1.0.0:
    resolution: {integrity: sha512-f}

  z@1.0.0:
    resolution: {integrity: sha512-g}

snapshots:

  left-pad@1.3.0:
    dependencies:
      kept: 0.9.0

  kept@0.9.0: {}

  '@scope/dep@2.0.1(y@1.0.0)':
    dependencies:
      '@scope/nested': 3.0.0
      y: 1.0.0
    optionalDependencies:
      from-git: ${GIT_SOURCE}
      z: 1.0.0

  '@scope/nested@3.0.0': {}

  real-name@4.5.6: {}

  from-git@${GIT_SOURCE}: {}

  y@1.0.0: {}

  z@1.0.0: {}
`;

const WORKSPACES: Record<string, Record<string, unknown>> = {
  "packages/core": {
    name: "@mapcairn/core",
    version: "1.2.3",
    dependencies: { "left-pad": "^1.0.0", "@scope/dep": "^2.0.0" },
    peerDependencies: { lit: "^3.0.0", react: "^19.0.0" },
    peerDependenciesMeta: { react: { optional: true } },
  },
  "packages/theme": { name: "@mapcairn/theme", version: "1.2.3" },
};

const INSTALLED: Record<string, Record<string, unknown>> = {
  "left-pad@1.3.0": { name: "left-pad", version: "1.3.0", license: "MIT" },
  "kept@0.9.0": { name: "kept", version: "0.9.0", license: { type: "ISC" } },
  "@scope/dep@2.0.1": {
    name: "@scope/dep",
    version: "2.0.1",
    license: "Apache-2.0",
  },
  "real-name@4.5.6": {
    name: "real-name",
    version: "9.9.9",
    license: "GPL-3.0",
  },
};

const STORE = "node_modules/.pnpm";
const DEP_SNAPSHOT = `${STORE}/@scope/dep@2.0.1(y@1.0.0)`;
const GIT_SNAPSHOT = `${STORE}/from-git@${GIT_SOURCE}`;

function read(installed: Record<string, Record<string, unknown>> = INSTALLED) {
  return packagesFromPnpmLock(parsePnpmLock(LOCK), {
    workspace: (folder: string) => WORKSPACES[folder] ?? null,
    installed: (name: string, version: string) =>
      installed[`${name}@${version}`] ?? null,
  });
}

describe("parsePnpmLock", () => {
  it("takes the project's document when an environment document comes first", () => {
    const lock = parsePnpmLock(LOCK);
    expect(Object.keys(lock.importers)).toContain("packages/core");
    expect(lock.snapshots["pnpm@12.0.0"]).toBeUndefined();
  });

  it("reads a lockfile with a single document", () => {
    expect(parsePnpmLock("lockfileVersion: '9.0'\nimporters: {}\n")).toEqual({
      lockfileVersion: "9.0",
      importers: {},
    });
  });
});

describe("packagesFromPnpmLock", () => {
  const packages = read();

  it("describes a workspace as npm does: a folder entry and a link to it", () => {
    expect(packages["node_modules/@mapcairn/core"]).toEqual({
      link: true,
      resolved: "packages/core",
    });
    expect(packages["packages/core"]).toMatchObject({
      name: "@mapcairn/core",
      version: "1.2.3",
      dependencies: { "left-pad": "^1.0.0", "@scope/dep": "^2.0.0" },
      peerDependencies: { lit: "^3.0.0", react: "^19.0.0" },
      peerDependenciesMeta: { react: { optional: true } },
    });
  });

  it("falls back to the importer's specifiers when a workspace has no manifest", () => {
    const bare = packagesFromPnpmLock(parsePnpmLock(LOCK), {
      workspace: () => null,
      installed: () => null,
    });
    expect(bare["packages/core"].dependencies).toEqual({
      "left-pad": "^1.0.0",
      "@scope/dep": "^2.0.0",
      aliased: "npm:real-name@4.5.6",
    });
  });

  it("resolves a workspace's dependencies to snapshot keys and links", () => {
    expect(packages["packages/core"].resolvedDependencies).toEqual({
      "left-pad": `${STORE}/left-pad@1.3.0`,
      "@scope/dep": DEP_SNAPSHOT,
      aliased: `${STORE}/real-name@4.5.6`,
      "@mapcairn/theme": "node_modules/@mapcairn/theme",
    });
  });

  it("resolves a snapshot's edges, its installed peers and optional dependencies included", () => {
    expect(packages[DEP_SNAPSHOT].resolvedDependencies).toEqual({
      "@scope/nested": `${STORE}/@scope/nested@3.0.0`,
      y: `${STORE}/y@1.0.0`,
      "from-git": GIT_SNAPSHOT,
      z: `${STORE}/z@1.0.0`,
    });
  });

  it("gives each snapshot its own key", () => {
    const keys = Object.keys(packages).filter((key) => key.startsWith(STORE));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toHaveLength(8);
  });

  it("carries versions, dependencies and optional peers of a package", () => {
    expect(packages[DEP_SNAPSHOT]).toMatchObject({
      name: "@scope/dep",
      version: "2.0.1",
      optionalDependencies: { "from-git": GIT_SOURCE },
      peerDependencies: { y: "^1", z: "^1" },
      peerDependenciesMeta: { z: { optional: true } },
    });
  });

  it("leaves an installed peer out of the dependencies, required or optional, so the peers alone decide whether it is followed", () => {
    expect(packages[DEP_SNAPSHOT].dependencies).toEqual({
      "@scope/nested": "3.0.0",
    });
    expect(packages[DEP_SNAPSHOT].optionalDependencies).toEqual({
      "from-git": GIT_SOURCE,
    });
  });

  it("takes the licence from the installed manifest, in its string form only", () => {
    expect(packages[`${STORE}/left-pad@1.3.0`].license).toBe("MIT");
    expect(packages[DEP_SNAPSHOT].license).toBe("Apache-2.0");
    expect(packages[`${STORE}/kept@0.9.0`].license).toBeUndefined();
  });

  it("names an alias by the package it installs", () => {
    expect(packages[`${STORE}/real-name@4.5.6`]).toMatchObject({
      name: "real-name",
      version: "4.5.6",
    });
  });

  it("leaves the licence out when the installed manifest is another version of the package", () => {
    expect(packages[`${STORE}/real-name@4.5.6`].license).toBeUndefined();
  });

  it("flags a package from a git or tarball source and trusts no licence for it", () => {
    expect(packages[GIT_SNAPSHOT].nonRegistry).toBe(true);
    expect(packages[GIT_SNAPSHOT].license).toBeUndefined();
    expect(packages[`${STORE}/left-pad@1.3.0`].nonRegistry).toBeUndefined();
  });

  it("lists a dependency of the root workspace as node_modules/<name>", () => {
    expect(packages["node_modules/left-pad"]).toMatchObject({
      name: "left-pad",
      version: "1.3.0",
      license: "MIT",
    });
    expect(packages["node_modules/left-pad"].nonRegistry).toBeUndefined();
  });

  it("leaves the licence out when the package is not installed", () => {
    expect(read({})[`${STORE}/left-pad@1.3.0`].license).toBeUndefined();
  });
});

describe("readLockfile", () => {
  const made: string[] = [];

  afterEach(() => {
    for (const folder of made.splice(0)) {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  function checkout(): string {
    const root = mkdtempSync(path.join(tmpdir(), "mapcairn-lockfile-"));
    made.push(root);
    writeFileSync(path.join(root, "pnpm-lock.yaml"), LOCK);
    return root;
  }

  function install(
    root: string,
    folder: string,
    name: string,
    manifest: object,
  ): void {
    const target = path.join(root, STORE, folder, "node_modules", name);
    mkdirSync(target, { recursive: true });
    writeFileSync(path.join(target, "package.json"), JSON.stringify(manifest));
  }

  it("finds an installed licence in the store folder pnpm names, peer suffix and scope included", () => {
    const root = checkout();
    install(root, "@scope+dep@2.0.1_y@1.0.0", "@scope/dep", {
      name: "@scope/dep",
      version: "2.0.1",
      license: "ISC",
    });
    const { packages } = readLockfile(root);
    expect(packages[DEP_SNAPSHOT].license).toBe("ISC");
    expect(packages[`${STORE}/left-pad@1.3.0`].license).toBeUndefined();
  });

  it("does not take a store folder whose version only starts the same", () => {
    const root = checkout();
    install(root, "left-pad@1.3.01", "left-pad", {
      name: "left-pad",
      version: "1.3.0",
      license: "MIT",
    });
    expect(
      readLockfile(root).packages[`${STORE}/left-pad@1.3.0`].license,
    ).toBeUndefined();
  });

  it("reads the manifests of the workspace folders", () => {
    const root = checkout();
    mkdirSync(path.join(root, "packages/core"), { recursive: true });
    writeFileSync(
      path.join(root, "packages/core/package.json"),
      JSON.stringify(WORKSPACES["packages/core"]),
    );
    expect(readLockfile(root).packages["packages/core"].version).toBe("1.2.3");
  });

  it("reads what the fixture writes from an npm-shaped description", () => {
    const root = mkdtempSync(path.join(tmpdir(), "mapcairn-lockfile-"));
    made.push(root);
    writePnpmLock(root, {
      "": {},
      "packages/core": { name: "@mapcairn/core", dependencies: { a: "1" } },
      "node_modules/a": { version: "1.0.0", license: "MIT" },
      "node_modules/@mapcairn/core": { link: true, resolved: "packages/core" },
    });
    const { packages } = readLockfile(root);
    expect(packages["packages/core"].resolvedDependencies).toEqual({
      a: `${STORE}/a@1.0.0`,
    });
    expect(packages[`${STORE}/a@1.0.0`].license).toBe("MIT");
  });
});

describe("the lockfile of this repository", () => {
  const { packages } = readLockfile(REPO);

  it("lists the root's dependencies as node_modules/<name>, as the version steps read them", () => {
    expect(typeof packages["node_modules/yaml"].version).toBe("string");
  });

  it.each(LOCKED_TOOLS)(
    "has a locked version of %s, which the consumer check pins in its apps",
    (name: string) => {
      expect(typeof packages[`node_modules/${name}`]?.version).toBe("string");
    },
  );

  it("walks to a tree the licence allowlist accepts", () => {
    const manifests = Object.fromEntries(
      SDK_PACKAGES.map((name: string) => [
        `packages/${name}`,
        JSON.parse(
          readFileSync(
            path.join(REPO, "packages", name, "package.json"),
            "utf8",
          ),
        ),
      ]),
    );
    const allowlist = JSON.parse(
      readFileSync(path.join(REPO, ALLOWLIST_FILE), "utf8"),
    );
    const report = checkSdkLicences({
      lockfile: { packages },
      manifests,
      allowlist,
    });
    expect(report.failures).toEqual([]);
    expect(report.checked).toBeGreaterThan(0);
  });
});

describe("lockedVersions", () => {
  const text = [
    "---",
    "lockfileVersion: '9.0'",
    "",
    "importers:",
    "",
    "  .:",
    "    packageManagerDependencies:",
    "      pnpm:",
    "        specifier: 12.25.1",
    "        version: 12.25.1",
    "",
    "---",
    "lockfileVersion: '9.0'",
    "",
    "importers:",
    "",
    "  .:",
    "    devDependencies:",
    "      '@types/react':",
    "        specifier: ^19.3.0",
    "        version: 19.3.3",
    "      react-dom:",
    "        specifier: ^19.3.1",
    "        version: 19.3.1(react@19.3.1)",
    "      x:",
    "        specifier: ^1.0.0",
    "        version: 1.0.0",
    "",
    "  packages/map:",
    "    dependencies:",
    "      lit:",
    "        specifier: ^3.0.0",
    "        version: 3.0.0",
    "      only-in-map:",
    "        specifier: ^4.0.0",
    "        version: 4.0.0",
    "",
    "packages:",
    "",
    "  other@1.0.0:",
    "    resolution: {}",
    "",
    "snapshots:",
    "",
    "  lit@3.0.0:",
    "    dependencies:",
    "      deep@9.9.9: {}",
    "",
    "  x@2.0.0: {}",
    "",
    "  webpack@5.9.0(esbuild@0.28.2):",
    "    dependencies: {}",
    "",
    "  webpack@5.10.0(esbuild@0.28.2):",
    "    dependencies: {}",
    "",
    "  webpack@5.2.0: {}",
    "",
  ].join("\n");

  it("reads a dependency of the root workspace, without its peer suffix, quoted or not", () => {
    expect(lockedVersions(text, ["react-dom", "@types/react"])).toEqual({
      "react-dom": "19.3.1",
      "@types/react": "19.3.3",
    });
  });

  it("takes the newest installed version of a package that only a dependency brings", () => {
    expect(lockedVersions(text, ["webpack"])).toEqual({ webpack: "5.10.0" });
  });

  it("prefers the root's own dependency to a newer installed version", () => {
    expect(lockedVersions(text, ["x"])).toEqual({ x: "1.0.0" });
  });

  it("ignores the environment document", () => {
    expect(() => lockedVersions(text, ["pnpm"])).toThrow(/pnpm/);
  });

  it("ignores a dependency of another workspace that no snapshot holds", () => {
    expect(() => lockedVersions(text, ["only-in-map"])).toThrow(/only-in-map/);
  });

  it("ignores an indented line that holds an @, and a package listed only under packages", () => {
    expect(() => lockedVersions(text, ["deep"])).toThrow(/deep/);
    expect(() => lockedVersions(text, ["other"])).toThrow(/other/);
  });

  it("fails for a package the lockfile does not hold, rather than guessing a range", () => {
    expect(() => lockedVersions(text, ["left-pad"])).toThrow(
      /left-pad is not in the root lockfile/,
    );
  });

  it("gives the version the full reader gives for every tool the consumer check pins", () => {
    const real = readFileSync(path.join(REPO, "pnpm-lock.yaml"), "utf8");
    const { packages } = readLockfile(REPO);

    expect(lockedVersions(real, LOCKED_TOOLS)).toEqual(
      Object.fromEntries(
        LOCKED_TOOLS.map((name: string) => [
          name,
          packages[`node_modules/${name}`].version,
        ]),
      ),
    );
  });
});
