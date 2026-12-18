// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  installFlags,
  installThenGate,
  publishedManifest,
  RELEASE_AGE_EXCLUSIONS,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/consumerCheck.mjs";
import {
  isolatedEnvironment,
  REGISTRY_FLAG,
  REGISTRY_READ_FLAGS,
  REMOVE_OPTIONS,
  runInSandbox,
  SCOPE_REGISTRY_FLAG,
  sandboxedEnvironment,
  sandboxNpmPins,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/npm.mjs";
import {
  installedVersionProblems,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/peersLeg.mjs";
import {
  run as runTool,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/tools.mjs";
import {
  auditProblems,
  compareWithTarballs,
  distTagReport,
  integrityReport,
  parsePackageTags,
  parsePublishedArguments,
  parseRegistryDist,
  provenanceReport,
  publishedTypeProblems,
  tarballDigests,
  verifyPublished,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/verifyPublished.mjs";
import {
  SDK_PACKAGES,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/sdkPackages.mjs";

const LOCKED = {
  react: "19.2.0",
  "react-dom": "19.2.0",
  vite: "8.0.0",
  typescript: "7.0.2",
  "@types/react": "19.2.0",
  "@types/react-dom": "19.2.0",
};

describe("publishedManifest", () => {
  const manifest = publishedManifest({
    version: "0.1.0-rc.2",
    versions: LOCKED,
  });

  it("asks the registry for the exact published version of each SDK package", () => {
    expect(manifest.dependencies).toMatchObject({
      "@mapcairn/core": "0.1.0-rc.2",
      "@mapcairn/map": "0.1.0-rc.2",
      "@mapcairn/theme": "0.1.0-rc.2",
      react: "19.2.0",
    });
  });

  it("points at no tarball and overrides nothing, so the registry copy is what is installed", () => {
    expect(JSON.stringify(manifest)).not.toContain("file:");
    expect(manifest.overrides).toBeUndefined();
  });

  it("keeps the locked third-party tools", () => {
    expect(manifest.devDependencies).toMatchObject({
      typescript: "7.0.2",
      vite: "8.0.0",
      "@types/react": "19.2.0",
    });
  });
});

describe("RELEASE_AGE_EXCLUSIONS", () => {
  it("exempts the SDK packages from the minimum release age and nothing else", () => {
    expect(RELEASE_AGE_EXCLUSIONS).toEqual([
      "--min-release-age-exclude=@mapcairn/core",
      "--min-release-age-exclude=@mapcairn/theme",
      "--min-release-age-exclude=@mapcairn/map",
      "--min-release-age-exclude=@mapcairn/adapter-maplibre",
      "--min-release-age-exclude=@mapcairn/sdk",
    ]);
  });
});

describe("installFlags", () => {
  it("exempts the SDK packages from the release age only when installing a published version", () => {
    expect(installFlags({ published: null })).toEqual([]);
    expect(installFlags({ published: "0.1.0" })).toEqual([
      ...RELEASE_AGE_EXCLUSIONS,
      REGISTRY_FLAG,
    ]);
  });

  it("adds the extra flags after the exemptions, and keeps them when nothing is exempt", () => {
    expect(
      installFlags({ published: null, extra: ["--legacy-peer-deps"] }),
    ).toEqual(["--legacy-peer-deps"]);
    expect(
      installFlags({ published: "0.1.0", extra: ["--legacy-peer-deps"] }),
    ).toEqual(["--legacy-peer-deps", ...RELEASE_AGE_EXCLUSIONS, REGISTRY_FLAG]);
  });
});

describe("parsePublishedArguments", () => {
  it("takes one version and expects provenance, as a release published from the workflow has it", () => {
    expect(parsePublishedArguments(["0.1.0"])).toEqual({
      version: "0.1.0",
      requireProvenance: true,
    });
    expect(parsePublishedArguments(["0.1.0-rc.2"])).toEqual({
      version: "0.1.0-rc.2",
      requireProvenance: true,
    });
  });

  it("lets a release that was published by hand say it has none, in either order", () => {
    expect(parsePublishedArguments(["0.1.0-rc.1", "--no-provenance"])).toEqual({
      version: "0.1.0-rc.1",
      requireProvenance: false,
    });
    expect(parsePublishedArguments(["--no-provenance", "0.1.0-rc.1"])).toEqual({
      version: "0.1.0-rc.1",
      requireProvenance: false,
    });
  });

  it.each([
    [[]],
    [["v0.1.0"]],
    [["0.1.0", "folder", "extra"]],
    [["0.1.0", "--folder"]],
    [["0.1.0", ""]],
    [["--version=0.1.0"]],
    [["0.1"]],
    [["0.1.0", "--require-provenance"]],
    [["--no-provenance"]],
  ])("refuses %j", (argv) => {
    expect(() => parsePublishedArguments(argv)).toThrow(/Usage/);
  });
});

describe("parsePublishedArguments with a folder", () => {
  it("takes an optional folder of the release's tarballs after the version", () => {
    expect(parsePublishedArguments(["0.1.0-rc.3", "/tmp/tarballs"])).toEqual({
      version: "0.1.0-rc.3",
      requireProvenance: true,
      folder: "/tmp/tarballs",
    });
    expect(
      parsePublishedArguments([
        "--no-provenance",
        "0.1.0-rc.3",
        "/tmp/tarballs",
      ]),
    ).toEqual({
      version: "0.1.0-rc.3",
      requireProvenance: false,
      folder: "/tmp/tarballs",
    });
  });
});

describe("parseRegistryDist", () => {
  it("reads the integrity and shasum of a version", () => {
    expect(
      parseRegistryDist({
        status: 0,
        stdout: JSON.stringify({ integrity: "sha512-AAA=", shasum: "ab12" }),
        stderr: "",
      }),
    ).toEqual({ exists: true, integrity: "sha512-AAA=", shasum: "ab12" });
  });

  it("keeps a missing integrity as missing, so the report can fail on it", () => {
    expect(
      parseRegistryDist({
        status: 0,
        stdout: JSON.stringify({ shasum: "ab12" }),
        stderr: "",
      }),
    ).toEqual({ exists: true, integrity: undefined, shasum: "ab12" });
  });

  it("says a version npm does not have is not there, and a failed read is unusable", () => {
    expect(
      parseRegistryDist({
        status: 1,
        stdout: "",
        stderr: "npm error code E404",
      }),
    ).toEqual({ exists: false });
    expect(
      parseRegistryDist({ status: 1, stdout: "", stderr: "ETIMEDOUT" }),
    ).toBeNull();
    expect(
      parseRegistryDist({ status: 0, stdout: "not json", stderr: "" }),
    ).toBeNull();
    expect(
      parseRegistryDist({ status: 0, stdout: "null", stderr: "" }),
    ).toBeNull();
  });
});

describe("tarballDigests", () => {
  it("gives the SHA-512 as an SRI string and the SHA-1 as hex, as npm records them", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "mapcairn-digests-"));
    try {
      const file = path.join(folder, "mapcairn-core-0.1.0.tgz");
      writeFileSync(file, "abc");
      expect(tarballDigests(file)).toEqual({
        integrity: `sha512-${createHash("sha512").update("abc").digest("base64")}`,
        shasum: "a9993e364706816aba3e25717850c26c9cd0d89d",
      });
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
});

describe("integrityReport", () => {
  const VERSION = "0.1.0-rc.3";
  const SHA512 = (letter: string) => `sha512-${letter.repeat(86)}==`;
  const SHA1 = (letter: string) => letter.repeat(40);
  const attested = { integrity: SHA512("A"), shasum: SHA1("a") };
  const files = SDK_PACKAGES.map(
    (name: string) => `mapcairn-${name}-${VERSION}.tgz`,
  );
  const letters = "ABCDEFGH";
  const digestFor = (index: number) => ({
    integrity: SHA512(letters[index]),
    shasum: SHA1(letters[index].toLowerCase()),
  });
  const digestOf = (file: string) => digestFor(files.indexOf(file));
  const matching = Object.fromEntries(
    SDK_PACKAGES.map((name: string, index: number) => [
      `@mapcairn/${name}`,
      { exists: true, ...digestFor(index) },
    ]),
  );
  const run = (overrides: {
    answers?: Record<string, unknown>;
    files?: string[];
    folder?: string | undefined;
    digestOf?: (file: string) => unknown;
  }) =>
    integrityReport({
      version: VERSION,
      folder: "folder" in overrides ? overrides.folder : "/tarballs",
      answers: { ...matching, ...overrides.answers },
      files: overrides.files ?? files,
      digestOf: overrides.digestOf ?? digestOf,
    });

  it("passes when every package's registry digests are those of the attested tarball", () => {
    const report = run({});
    expect(report.problems).toEqual([]);
    expect(report.lines).toHaveLength(SDK_PACKAGES.length);
    expect(report.lines[0]).toMatch(
      /@mapcairn\/core.*match the attested tarball/,
    );
  });

  it("fails a package whose integrity differs, naming it, both digests and the cause", () => {
    const mapIndex = SDK_PACKAGES.indexOf("map");
    const report = run({
      answers: {
        "@mapcairn/map": {
          exists: true,
          ...digestFor(mapIndex),
          integrity: SHA512("Z"),
        },
      },
    });
    expect(report.problems).toHaveLength(1);
    const [problem] = report.problems;
    expect(problem).toContain("@mapcairn/map");
    expect(problem).toContain(SHA512("Z"));
    expect(problem).toContain(digestFor(mapIndex).integrity);
    expect(problem).toMatch(/differs from the attested tarball/);
  });

  it("fails a package whose shasum differs even when the integrity matches", () => {
    const report = run({
      answers: {
        "@mapcairn/core": { exists: true, ...attested, shasum: SHA1("b") },
      },
    });
    expect(report.problems).toHaveLength(1);
    expect(report.problems[0]).toContain(SHA1("b"));
    expect(report.problems[0]).toContain(SHA1("a"));
  });

  it("compares the integrity as written, so a hex digest is not read as a match", () => {
    const report = run({
      answers: {
        "@mapcairn/theme": { exists: true, ...attested, integrity: SHA1("a") },
      },
    });
    expect(report.problems[0]).toContain("@mapcairn/theme");
  });

  it("digests the tarball of each package, not another one", () => {
    const swapped = run({
      answers: {
        "@mapcairn/core": { exists: true, ...digestFor(1) },
      },
    });
    expect(swapped.problems).toHaveLength(1);
    expect(swapped.problems[0]).toContain("@mapcairn/core");
  });

  it("fails an integrity that lists more than one sha512 hash, even when one matches", () => {
    const report = run({
      answers: {
        "@mapcairn/theme": {
          exists: true,
          ...digestFor(1),
          integrity: `${SHA512("Z")} ${digestFor(1).integrity}`,
        },
      },
    });
    expect(report.problems).toHaveLength(1);
    expect(report.problems[0]).toContain("@mapcairn/theme");
  });

  it.each([
    ["no integrity", { exists: true, shasum: SHA1("a") }],
    ["no shasum", { exists: true, integrity: SHA512("A") }],
    ["no usable answer", null],
    ["the version missing", { exists: false }],
  ])("fails, and does not pass, on %s from the registry", (_label, answer) => {
    const report = run({ answers: { "@mapcairn/theme": answer } });
    expect(report.problems).toHaveLength(1);
    expect(report.problems[0]).toContain("@mapcairn/theme");
    expect(report.lines.join("\n")).not.toContain("@mapcairn/theme");
  });

  it("fails a package whose tarball is not in the folder, and compares the rest", () => {
    const report = run({
      files: files.filter((file: string) => !file.includes("-theme-")),
    });
    expect(report.problems).toHaveLength(1);
    expect(report.problems[0]).toContain("@mapcairn/theme");
    expect(report.problems[0]).toContain(`mapcairn-theme-${VERSION}.tgz`);
    expect(report.lines).toHaveLength(SDK_PACKAGES.length - 1);
  });

  it("looks only for the exact tarball name of the version", () => {
    const report = run({
      files: files.map((file: string) => file.replace(VERSION, "0.1.0-rc.2")),
    });
    expect(report.problems).toHaveLength(SDK_PACKAGES.length);
  });

  it("says plainly that nothing was compared when no folder is given", () => {
    const report = run({ folder: undefined });
    expect(report.problems).toEqual([]);
    expect(report.lines).toHaveLength(1);
    expect(report.lines[0]).toMatch(
      /integrity of the registry bytes was not compared/,
    );
  });
});

describe("compareWithTarballs", () => {
  const VERSION = "0.1.0-rc.3";
  const fileFor = (name: string) => `mapcairn-${name}-${VERSION}.tgz`;
  const sha512 = (bytes: string) =>
    `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
  const sha1 = (bytes: string) =>
    createHash("sha1").update(bytes).digest("hex");

  /** A folder of tarballs and a fake registry that holds exactly their bytes. */
  const setup = () => {
    const folder = mkdtempSync(path.join(tmpdir(), "mapcairn-compare-"));
    const bytes: Record<string, string> = {};
    for (const name of SDK_PACKAGES) {
      bytes[name] = `tarball bytes of ${name}`;
      writeFileSync(path.join(folder, fileFor(name)), bytes[name]);
    }
    const asked: string[][] = [];
    const view = (args: string[]) => {
      asked.push(args);
      const name = args[0].slice(0, args[0].lastIndexOf("@"));
      const held = bytes[name.replace("@mapcairn/", "")];
      return {
        status: 0,
        stdout: JSON.stringify({ integrity: sha512(held), shasum: sha1(held) }),
        stderr: "",
      };
    };
    return { folder, bytes, view, asked };
  };

  it("passes for real files whose bytes are the registry's, asking for the dist of each exact version", () => {
    const { folder, view, asked } = setup();
    try {
      const report = compareWithTarballs({ version: VERSION, folder, view });
      expect(report.problems).toEqual([]);
      expect(report.lines).toHaveLength(SDK_PACKAGES.length);
      expect(asked).toContainEqual([
        `@mapcairn/core@${VERSION}`,
        "dist",
        "--json",
      ]);
    } finally {
      rmSync(folder, { recursive: true });
    }
  });

  it("fails the package whose file differs by one byte, and only that one", () => {
    const { folder, view } = setup();
    try {
      writeFileSync(
        path.join(folder, fileFor("theme")),
        "tarball bytes of theme!",
      );
      const report = compareWithTarballs({ version: VERSION, folder, view });
      expect(report.problems).toHaveLength(1);
      expect(report.problems[0]).toContain("@mapcairn/theme");
      expect(report.problems[0]).toMatch(/differs from the attested tarball/);
    } finally {
      rmSync(folder, { recursive: true });
    }
  });

  it("does not follow a symbolic link in place of a tarball", () => {
    const { folder, view } = setup();
    try {
      const target = path.join(folder, fileFor("theme"));
      unlinkSync(path.join(folder, fileFor("map")));
      symlinkSync(target, path.join(folder, fileFor("map")));
      const report = compareWithTarballs({ version: VERSION, folder, view });
      expect(report.problems).toHaveLength(1);
      expect(report.problems[0]).toContain("@mapcairn/map");
      expect(report.problems[0]).toMatch(/regular file/);
    } finally {
      rmSync(folder, { recursive: true });
    }
  });

  it("fails a package whose tarball is not in the folder", () => {
    const { folder, view } = setup();
    try {
      unlinkSync(path.join(folder, fileFor("core")));
      const report = compareWithTarballs({ version: VERSION, folder, view });
      expect(report.problems).toHaveLength(1);
      expect(report.problems[0]).toContain("@mapcairn/core");
    } finally {
      rmSync(folder, { recursive: true });
    }
  });

  it("reads nothing and says nothing was compared when no folder is given", () => {
    const view = () => {
      throw new Error("the registry must not be read");
    };
    const report = compareWithTarballs({
      version: VERSION,
      folder: undefined,
      view,
    });
    expect(report.problems).toEqual([]);
    expect(report.lines[0]).toMatch(/was not compared/);
  });
});

describe("auditProblems", () => {
  it("passes a clean audit that verified signatures", () => {
    expect(
      auditProblems({
        status: 0,
        stdout:
          "audited 190 packages in 2s\n\n190 packages have verified registry signatures\n\n4 packages have verified attestations\n",
        stderr: "",
      }),
    ).toEqual([]);
  });

  it("fails when the audit fails", () => {
    expect(
      auditProblems({
        status: 1,
        stdout: "1 package has an invalid registry signature",
        stderr: "",
      }),
    ).toEqual([
      "npm audit signatures failed:\n1 package has an invalid registry signature",
    ]);
  });

  it("fails when no registry signature was verified, so an empty audit cannot pass", () => {
    expect(
      auditProblems({ status: 0, stdout: "audited 0 packages\n", stderr: "" }),
    ).toEqual(["npm audit signatures verified no registry signatures"]);
  });
});

describe("provenanceReport", () => {
  const names = [
    "@mapcairn/core",
    "@mapcairn/theme",
    "@mapcairn/map",
    "@mapcairn/adapter-maplibre",
    "@mapcairn/sdk",
  ];
  const answers = (provenance: boolean | null) =>
    Object.fromEntries(
      names.map((name) => [
        name,
        provenance === null
          ? null
          : { exists: true, latest: "0.1.0", provenance },
      ]),
    );

  it("says plainly which packages have provenance and which do not, without failing by default", () => {
    const report = provenanceReport(
      {
        ...answers(true),
        "@mapcairn/map": { exists: true, provenance: false },
      },
      false,
    );
    expect(report.problems).toEqual([]);
    expect(report.lines).toContain(
      "@mapcairn/core: the registry lists a provenance attestation (existence only; npm audit signatures verifies it)",
    );
    expect(report.lines).toContain("@mapcairn/map: no provenance");
  });

  it("fails every package without provenance when it is required", () => {
    const report = provenanceReport(answers(false), true);
    expect(report.problems).toHaveLength(SDK_PACKAGES.length);
    expect(report.problems[0]).toMatch(/@mapcairn\/core has no provenance/);
  });

  it("passes when every package has it and it is required", () => {
    expect(provenanceReport(answers(true), true).problems).toEqual([]);
  });

  it("fails, required or not, on a package the registry did not answer for or does not have", () => {
    expect(provenanceReport(answers(null), false).problems).toHaveLength(
      SDK_PACKAGES.length,
    );
    expect(
      provenanceReport(
        { ...answers(true), "@mapcairn/core": { exists: false } },
        false,
      ).problems,
    ).toEqual(["@mapcairn/core is not on the registry"]);
  });
});

describe("distTagReport", () => {
  const all = (answer: unknown) =>
    Object.fromEntries(
      (SDK_PACKAGES as string[]).map((name) => [`@mapcairn/${name}`, answer]),
    );

  it("expects a prerelease on next, and reports latest without judging it", () => {
    const report = distTagReport({
      version: "0.1.0-rc.2",
      expected: "next",
      answers: all({
        tags: { latest: "0.1.0-rc.1", next: "0.1.0-rc.2" },
        versions: ["0.1.0-rc.1", "0.1.0-rc.2"],
      }),
    });
    expect(report.problems).toEqual([]);
    expect(report.lines.join("\n")).toContain("next is 0.1.0-rc.2");
    expect(report.lines.join("\n")).toContain("latest is 0.1.0-rc.1");
  });

  it("accepts the latest that npm gave a package's first version, and names the rule", () => {
    const report = distTagReport({
      version: "0.1.0-rc.1",
      expected: "next",
      answers: all({
        tags: { latest: "0.1.0-rc.1", next: "0.1.0-rc.1" },
        versions: ["0.1.0-rc.1"],
      }),
    });
    expect(report.problems).toEqual([]);
    expect(report.lines.join("\n")).toContain("first version");
  });

  it("accepts latest on the prerelease when the registry holds no stable version, and names the rule", () => {
    const report = distTagReport({
      version: "0.1.0-rc.3",
      expected: "next",
      answers: all({
        tags: { latest: "0.1.0-rc.3", next: "0.1.0-rc.3" },
        versions: ["0.0.0-stage", "0.1.0-rc.3"],
      }),
    });
    expect(report.problems).toEqual([]);
    const text = report.lines.join("\n");
    expect(text).toContain("no stable version exists");
    expect(text).toContain("no-stable-version rule");
    expect(text).toContain("0.0.0-stage");
  });

  it("fails a candidate whose latest sits on it once a stable version exists, naming that version", () => {
    const report = distTagReport({
      version: "0.1.1-rc.1",
      expected: "next",
      answers: all({
        tags: { latest: "0.1.1-rc.1", next: "0.1.1-rc.1" },
        versions: ["0.1.0", "0.1.1-rc.1"],
      }),
    });
    expect(report.problems).toHaveLength(SDK_PACKAGES.length);
    expect(report.problems[0]).toContain("0.1.0");
  });

  it("fails a prerelease that took latest over from a stable version, naming it", () => {
    const report = distTagReport({
      version: "0.1.0-rc.2",
      expected: "next",
      answers: all({
        tags: { latest: "0.1.0-rc.2", next: "0.1.0-rc.2" },
        versions: ["0.0.9", "0.1.0-rc.2"],
      }),
    });
    expect(report.problems).toHaveLength(SDK_PACKAGES.length);
    expect(report.problems[0]).toContain("latest");
    expect(report.problems[0]).toContain("0.0.9");
  });

  it("fails when the expected tag does not point at the version", () => {
    const report = distTagReport({
      version: "0.1.0-rc.2",
      expected: "next",
      answers: all({
        tags: { latest: "0.1.0-rc.1", next: "0.1.0-rc.1" },
        versions: ["0.1.0-rc.1", "0.1.0-rc.2"],
      }),
    });
    expect(report.problems[0]).toContain("next is 0.1.0-rc.1, not 0.1.0-rc.2");
  });

  it("expects a stable release on latest, and an older one on previous", () => {
    expect(
      distTagReport({
        version: "0.1.0",
        expected: "latest",
        answers: all({
          tags: { latest: "0.1.0", next: "0.1.0-rc.2" },
          versions: ["0.1.0-rc.1", "0.1.0-rc.2", "0.1.0"],
        }),
      }).problems,
    ).toEqual([]);
    expect(
      distTagReport({
        version: "0.1.0",
        expected: "latest",
        answers: all({
          tags: { latest: "0.1.0-rc.2" },
          versions: ["0.1.0-rc.1", "0.1.0-rc.2"],
        }),
      }).problems[0],
    ).toContain("latest is 0.1.0-rc.2, not 0.1.0");
    expect(
      distTagReport({
        version: "0.1.1",
        expected: "previous",
        answers: all({
          tags: { latest: "0.2.0", previous: "0.1.1" },
          versions: ["0.1.0", "0.1.1", "0.2.0"],
        }),
      }).problems,
    ).toEqual([]);
  });

  it("fails a package whose tags could not be read", () => {
    const report = distTagReport({
      version: "0.1.0",
      expected: "latest",
      answers: all(null),
    });
    expect(report.problems).toHaveLength(SDK_PACKAGES.length);
    expect(report.problems[0]).toContain("could not be read");
  });
});

describe("parsePackageTags", () => {
  const ok = (stdout: string) => ({ status: 0, stdout, stderr: "" });
  const missing = { status: 1, stdout: "", stderr: "npm error code E404" };

  it("reads where the expected tag and latest point, and which versions there are", () => {
    expect(
      parsePackageTags({
        expected: "next",
        expectedResult: ok("0.1.0-rc.2\n"),
        latestResult: ok("0.1.0-rc.1\n"),
        versionsResult: ok('["0.1.0-rc.1","0.1.0-rc.2"]'),
      }),
    ).toEqual({
      tags: { latest: "0.1.0-rc.1", next: "0.1.0-rc.2" },
      versions: ["0.1.0-rc.1", "0.1.0-rc.2"],
    });
  });

  it("lists the single version npm prints as a string, and leaves out a tag that is not set", () => {
    expect(
      parsePackageTags({
        expected: "previous",
        expectedResult: missing,
        latestResult: ok("0.2.0"),
        versionsResult: ok('"0.2.0"'),
      }),
    ).toEqual({ tags: { latest: "0.2.0" }, versions: ["0.2.0"] });
  });

  it("is null for any other failure, or an answer that is not JSON", () => {
    const other = {
      status: 1,
      stdout: "",
      stderr: "npm error code ECONNRESET",
    };
    for (const input of [
      {
        expectedResult: other,
        latestResult: ok("1.0.0"),
        versionsResult: ok("[]"),
      },
      {
        expectedResult: ok("1.0.0"),
        latestResult: other,
        versionsResult: ok("[]"),
      },
      {
        expectedResult: ok("1.0.0"),
        latestResult: ok("1.0.0"),
        versionsResult: other,
      },
      {
        expectedResult: ok("1.0.0"),
        latestResult: ok("1.0.0"),
        versionsResult: ok("x"),
      },
    ]) {
      expect(parsePackageTags({ expected: "latest", ...input })).toBeNull();
    }
  });
});

describe("publishedTypeProblems", () => {
  it("downloads every SDK package at the version into one folder and runs publint and attw on that folder", () => {
    const seen: { version: string; folder: string }[] = [];
    const checked: string[] = [];
    const problems = publishedTypeProblems({
      version: "0.2.0",
      download: (version: string, folder: string) => {
        seen.push({ version, folder });
      },
      typeCheck: (folder: string) => {
        checked.push(folder);
        return [];
      },
    });
    expect(problems).toEqual([]);
    expect(seen).toHaveLength(1);
    expect(seen[0].version).toBe("0.2.0");
    expect(checked).toEqual([seen[0].folder]);
  });

  it("returns what the tools found, and removes the folder either way", () => {
    let folder = "";
    const problems = publishedTypeProblems({
      version: "0.2.0",
      download: (_version: string, destination: string) => {
        folder = destination;
        writeFileSync(path.join(destination, "x.tgz"), "x");
      },
      typeCheck: () => ["core: attw failed"],
    });
    expect(problems).toEqual(["core: attw failed"]);
    expect(existsSync(folder)).toBe(false);
    expect(() =>
      publishedTypeProblems({
        version: "0.2.0",
        download: () => {
          throw new Error("npm pack failed");
        },
        typeCheck: () => [],
      }),
    ).toThrow("npm pack failed");
  });
});

describe("the registry flags", () => {
  it("name the public registry and revalidate the cache on every read", () => {
    expect(REGISTRY_FLAG).toBe("--registry=https://registry.npmjs.org/");
    expect(REGISTRY_READ_FLAGS).toEqual(
      expect.arrayContaining([REGISTRY_FLAG, "--prefer-online"]),
    );
  });
});

describe("sandboxedEnvironment", () => {
  const env = {
    PATH: "/bin",
    Path: "C:\\bin",
    SystemRoot: "C:\\Windows",
    TEMP: "/t",
    TMP: "/t",
    LANG: "en_GB.UTF-8",
    HOME: "/real",
    USERPROFILE: "C:\\Users\\real",
    NODE_AUTH_TOKEN: "a",
    NPM_TOKEN: "b",
    GH_TOKEN: "c",
    GITHUB_TOKEN: "d",
    NODE_OPTIONS: "--require /evil.js",
    npm_config_userconfig: "/real/.npmrc",
    HTTPS_PROXY: "http://user:secret@proxy",
  };
  const sandbox = sandboxedEnvironment("/throwaway", env, {
    realHome: "/real",
    platform: "darwin",
  });

  it("keeps the allowlist, whatever the case of the name", () => {
    expect(sandbox).toMatchObject({
      PATH: "/bin",
      Path: "C:\\bin",
      SystemRoot: "C:\\Windows",
      TEMP: "/t",
      TMP: "/t",
      LANG: "en_GB.UTF-8",
    });
  });

  it("leaves out tokens, NODE_OPTIONS, npm configuration and proxy addresses", () => {
    for (const name of [
      "NODE_AUTH_TOKEN",
      "NPM_TOKEN",
      "GH_TOKEN",
      "GITHUB_TOKEN",
      "NODE_OPTIONS",
      "npm_config_userconfig",
      "HTTPS_PROXY",
    ]) {
      expect(sandbox).not.toHaveProperty(name);
    }
  });

  it("points the home folders at the throwaway folder and keeps the real Playwright browsers reachable", () => {
    expect(sandbox.HOME).toBe("/throwaway");
    expect(sandbox.USERPROFILE).toBe("/throwaway");
    expect(sandbox.PLAYWRIGHT_BROWSERS_PATH).toBe(
      "/real/Library/Caches/ms-playwright",
    );
  });

  it("applies to isolatedEnvironment only inside runInSandbox", () => {
    const outside = isolatedEnvironment({ GH_TOKEN: "x", HOME: "/real" });
    expect(outside).toEqual({ GH_TOKEN: "x", HOME: "/real" });
    const home = mkdtempSync(path.join(tmpdir(), "mapcairn-sb-"));
    const inside = runInSandbox(home, () =>
      isolatedEnvironment({ GH_TOKEN: "x", HOME: "/real", PATH: "/bin" }),
    );
    expect(inside).not.toHaveProperty("GH_TOKEN");
    expect(inside.HOME).toBe(home);
    rmSync(home, REMOVE_OPTIONS);
    expect(isolatedEnvironment({ HOME: "/real" })).toEqual({ HOME: "/real" });
  });
});

describe("REMOVE_OPTIONS", () => {
  it("retries a removal Windows refuses while a file is still open", () => {
    expect(REMOVE_OPTIONS).toMatchObject({ recursive: true, force: true });
    expect(REMOVE_OPTIONS.maxRetries).toBeGreaterThan(0);
    expect(REMOVE_OPTIONS.retryDelay).toBeGreaterThan(0);
  });
});

describe("installedVersionProblems", () => {
  const REGISTRY = "https://registry.npmjs.org/@mapcairn/";
  const names = SDK_PACKAGES.map((name: string) => `@mapcairn/${name}`);
  const integrities = Object.fromEntries(
    names.map((name: string) => [name, `sha512-${name}`]),
  );
  const entry = (name: string, extra: Record<string, string> = {}) => ({
    version: "0.8.0",
    resolved: `${REGISTRY}${name.slice(9)}/-/${name.slice(9)}-0.8.0.tgz`,
    integrity: integrities[name],
    ...extra,
  });
  const packages = (
    overrides: Record<string, Record<string, string>> = {},
    omit: string[] = [],
  ) =>
    Object.fromEntries(
      names
        .filter((name: string) => !omit.includes(name))
        .map((name: string) => [
          `node_modules/${name}`,
          entry(name, overrides[name]),
        ]),
    );

  it("passes when every SDK package is exactly the published version, from the registry, with its digest", () => {
    expect(installedVersionProblems(packages(), "0.8.0", integrities)).toEqual(
      [],
    );
  });

  it("fails on another version, even one that shares a prefix", () => {
    expect(
      installedVersionProblems(
        packages({ "@mapcairn/core": { version: "0.8.0-rc.1" } }),
        "0.8.0",
        integrities,
      ),
    ).toEqual(["@mapcairn/core is installed at 0.8.0-rc.1, not 0.8.0"]);
  });

  it("fails on a package that is not installed", () => {
    expect(
      installedVersionProblems(
        packages({}, ["@mapcairn/theme"]),
        "0.8.0",
        integrities,
      ),
    ).toEqual(["@mapcairn/theme is not installed"]);
  });

  it("needs only the packages an app lists, and still checks any other that is installed", () => {
    const some = packages({}, ["@mapcairn/map", "@mapcairn/sdk"]);
    expect(
      installedVersionProblems(some, "0.8.0", integrities, ["@mapcairn/core"]),
    ).toEqual([]);
    expect(
      installedVersionProblems(some, "0.8.0", integrities, ["@mapcairn/map"]),
    ).toEqual(["@mapcairn/map is not installed"]);
  });

  it("fails on a package fetched from another place", () => {
    const [problem] = installedVersionProblems(
      packages({
        "@mapcairn/map": { resolved: "https://evil.example/map-0.8.0.tgz" },
      }),
      "0.8.0",
      integrities,
    );
    expect(problem).toMatch(/@mapcairn\/map was fetched from https:\/\/evil/);
  });

  it("fails on a digest other than the registry's, or none", () => {
    const wrong = installedVersionProblems(
      packages({ "@mapcairn/core": { integrity: "sha512-other" } }),
      "0.8.0",
      integrities,
    );
    expect(wrong[0]).toMatch(/@mapcairn\/core has the integrity sha512-other/);
    expect(
      installedVersionProblems(packages(), "0.8.0", {
        ...integrities,
        "@mapcairn/core": undefined,
      }),
    ).toHaveLength(1);
  });
});

describe("installThenGate", () => {
  it("runs the gate on the installed app, and stops the check when the gate throws", () => {
    const calls: string[] = [];
    const output = installThenGate({
      app: "/app",
      flags: ["--x"],
      install: (app: string, flags: string[]) => {
        calls.push(`install ${app} ${flags.join(",")}`);
        return "out";
      },
      gate: (app: string) => calls.push(`gate ${app}`),
    });
    expect(output).toBe("out");
    expect(calls).toEqual(["install /app --x", "gate /app"]);

    let checkApp = false;
    expect(() => {
      installThenGate({
        app: "/app",
        flags: [],
        install: () => "out",
        gate: () => {
          throw new Error("npm audit signatures failed");
        },
      });
      checkApp = true;
    }).toThrow(/audit signatures failed/);
    expect(checkApp).toBe(false);
  });

  it("only installs when there is no gate", () => {
    expect(
      installThenGate({
        app: "/app",
        flags: [],
        install: () => "out",
        gate: null,
      }),
    ).toBe("out");
  });
});

describe("the sandbox's npm pins", () => {
  it("gives every npm call empty configuration files and the registry for both scopes", () => {
    expect(sandboxNpmPins("/home")).toEqual([
      REGISTRY_FLAG,
      SCOPE_REGISTRY_FLAG,
      `--userconfig=${path.join("/home", "npmrc-user")}`,
      `--globalconfig=${path.join("/home", "npmrc-global")}`,
    ]);
    expect(SCOPE_REGISTRY_FLAG).toBe(
      "--@mapcairn:registry=https://registry.npmjs.org/",
    );
  });

  it("writes the configuration files empty when the sandbox starts", () => {
    const home = mkdtempSync(path.join(tmpdir(), "mapcairn-sb-"));
    try {
      runInSandbox(home, () => undefined);
      expect(readFileSync(path.join(home, "npmrc-user"), "utf8")).toBe("");
      expect(readFileSync(path.join(home, "npmrc-global"), "utf8")).toBe("");
    } finally {
      rmSync(home, REMOVE_OPTIONS);
    }
  });

  it("gives git and other tools the sandboxed environment too", () => {
    const home = mkdtempSync(path.join(tmpdir(), "mapcairn-sb-"));
    const before = process.env.GH_TOKEN;
    process.env.GH_TOKEN = "secret";
    try {
      const out = runInSandbox(home, () =>
        runTool(
          process.execPath,
          ["-p", "process.env.GH_TOKEN ?? 'none'"],
          home,
        ),
      );
      expect(out.stdout.trim()).toBe("none");
      expect(
        runTool(
          process.execPath,
          ["-p", "process.env.GH_TOKEN ?? 'none'"],
          home,
        ).stdout.trim(),
      ).toBe("secret");
    } finally {
      if (before === undefined) {
        delete process.env.GH_TOKEN;
      } else {
        process.env.GH_TOKEN = before;
      }
      rmSync(home, REMOVE_OPTIONS);
    }
  });
});

describe("verifyPublished", () => {
  const view = (args: string[]) => {
    const hasProvenance = args.includes("--json") && !args.includes("dist");
    return {
      status: 0,
      stderr: "",
      stdout: hasProvenance
        ? JSON.stringify({
            version: "0.8.0",
            dist: {
              attestations: {
                provenance: { predicateType: "https://slsa.dev/provenance/v1" },
              },
            },
          })
        : JSON.stringify({ integrity: "sha512-x", shasum: "y" }),
    };
  };
  const steps = (calls: string[]) => ({
    view,
    install: () => {
      calls.push("install");
      return [];
    },
    typeCheck: () => {
      calls.push("typeCheck");
      return [];
    },
    releaseTags: () => ["v0.8.0"],
  });

  it("installs and runs nothing when the registry digests differ from the tarball folder", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "mapcairn-vp-"));
    try {
      for (const name of SDK_PACKAGES) {
        writeFileSync(path.join(folder, `mapcairn-${name}-0.8.0.tgz`), "bytes");
      }
      const calls: string[] = [];
      const result = verifyPublished(
        { version: "0.8.0", requireProvenance: true, folder },
        steps(calls),
      );
      expect(result.problems.join("\n")).toMatch(/differs from the attested/);
      expect(calls).toEqual([]);
    } finally {
      rmSync(folder, REMOVE_OPTIONS);
    }
  });

  it("installs and runs nothing when required provenance is missing", () => {
    const calls: string[] = [];
    const result = verifyPublished(
      { version: "0.8.0", requireProvenance: true, folder: undefined },
      {
        ...steps(calls),
        view: () => ({
          status: 0,
          stderr: "",
          stdout: JSON.stringify({ version: "0.8.0", dist: {} }),
        }),
      },
    );
    expect(result.problems[0]).toMatch(/has no provenance, and it is required/);
    expect(calls).toEqual([]);
  });

  it("installs once the digest and provenance checks pass", () => {
    const calls: string[] = [];
    verifyPublished(
      { version: "0.8.0", requireProvenance: true, folder: undefined },
      steps(calls),
    );
    expect(calls).toEqual(["install", "typeCheck"]);
  });
});
