// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DESIGN_GUIDE_MARKER } from "../designGuide/DesignGuide";
import { TEST_SEAM_MARKER } from "./testSeam";

const script = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../scripts/verifyNoTestSeam.mjs",
);

/**
 * Each case spawns Node, which a loaded machine can take a few seconds to
 * start. The child gets a bounded time of its own, and the test a little more.
 */
const CHILD_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 20_000;

/**
 * This file's own directory, created once and removed once. Every case works
 * in a fresh numbered folder inside it, so no two cases (and no other test or
 * process using the system temp folder) share a path. Windows can briefly
 * hold newly written files open, so removal retries rather than failing.
 */
let base = "";
let cases = 0;

beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), "mapcairn-seam-"));
});

afterAll(() => {
  rmSync(base, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 100,
  });
});

/** A new, empty folder for one case. */
function caseRoot(): string {
  cases += 1;
  const root = join(base, `case-${cases}`);
  mkdirSync(root);
  return root;
}

/**
 * Where `cf build` puts the Worker's static assets (`assets`) and its bundle
 * (`bundle`). The `v1` in the path is a Build Output version, which the
 * script does not depend on.
 */
const WORKER_OUTPUT = ".cloudflare/output/v1/workers/default";

/** Makes a fake package whose build output holds the given files. */
function fakeBuild(files: Record<string, string>): string {
  const root = caseRoot();
  mkdirSync(join(root, WORKER_OUTPUT, "assets/assets"), { recursive: true });
  mkdirSync(join(root, WORKER_OUTPUT, "bundle"), { recursive: true });
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, WORKER_OUTPUT, path)), { recursive: true });
    writeFileSync(join(root, WORKER_OUTPUT, path), content);
  }
  return root;
}

function run(root: string, ...flags: string[]) {
  const result = spawnSync(
    process.execPath,
    [script, "--root", root, ...flags],
    { encoding: "utf8", timeout: CHILD_TIMEOUT_MS },
  );
  if (result.error) {
    throw result.error;
  }
  return result;
}

/** Every string of the test seam group that an e2e build must hold. */
const SEAM_NEEDLE_LIST = [
  TEST_SEAM_MARKER,
  "__MAPCAIRN_TEST_SERVICES__",
  "__MAPCAIRN_TEST_CATALOGUE__",
  "__MAPCAIRN_TEST_LANGUAGES__",
];
const SEAM_NEEDLES = SEAM_NEEDLE_LIST.join(" ");

describe("verifyNoTestSeam", { timeout: TEST_TIMEOUT_MS }, () => {
  it("passes for a build without the seam", () => {
    const root = fakeBuild({
      "assets/assets/app.js": "console.log('hello')",
      "bundle/index.js": "export default {}",
    });
    const result = run(root);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("absent");
  });

  it("fails and names the file when the marker is in the client build", () => {
    const root = fakeBuild({
      "assets/assets/app.js": 'console.info("MAPCAIRN_TEST_SEAM_MARKER")',
      "bundle/index.js": "export default {}",
    });
    const result = run(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("MAPCAIRN_TEST_SEAM_MARKER");
    expect(result.stderr).toContain("app.js");
  });

  it("fails when the window property is in the server build", () => {
    const root = fakeBuild({
      "assets/assets/app.js": "",
      "bundle/index.js": "window.__MAPCAIRN_TEST_SERVICES__",
    });
    const result = run(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("__MAPCAIRN_TEST_SERVICES__");
  });

  it("looks for the markers the source defines, so a rename cannot make it pass vacuously", () => {
    const seamSource = readFileSync(
      join(dirname(script), "../src/composition/testSeam.ts"),
      "utf8",
    );
    const windowProperty = /__[A-Z]+_TEST_SERVICES__/.exec(seamSource)?.[0];
    const catalogueProperty = /__[A-Z]+_TEST_CATALOGUE__/.exec(seamSource)?.[0];
    expect(windowProperty).toBeDefined();
    const languagesProperty = /__[A-Z]+_TEST_LANGUAGES__/.exec(seamSource)?.[0];
    expect(catalogueProperty).toBeDefined();
    expect(languagesProperty).toBeDefined();
    for (const marker of [
      TEST_SEAM_MARKER,
      windowProperty as string,
      catalogueProperty as string,
      languagesProperty as string,
      DESIGN_GUIDE_MARKER,
    ]) {
      const root = fakeBuild({ "assets/assets/app.js": marker });
      const result = run(root);
      expect(result.status, marker).toBe(1);
      expect(result.stderr).toContain(marker);
    }
  });

  it("cannot verify, and says so, when there is no build", () => {
    const root = caseRoot();
    const result = run(root);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Run the build first");
  });

  it("fails when the design guide marker is in the server build", () => {
    const root = fakeBuild({
      "assets/assets/app.js": "",
      "bundle/index.js": '"data-design-guide":"MAPCAIRN_DESIGN_GUIDE_MARKER"',
    });
    const result = run(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("MAPCAIRN_DESIGN_GUIDE_MARKER");
    expect(result.stderr).toContain("index.js");
  });

  it("fails, naming the file, when the style guide's client entry is in the output even though no marker is", () => {
    const root = fakeBuild({
      "assets/assets/js/page-design-AbC123.js": "export {}",
      "bundle/index.js": "export default {}",
    });
    const result = run(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("page-design-AbC123.js");
  });

  it("passes when only other pages' entries are in the output", () => {
    const root = fakeBuild({
      "assets/assets/js/page-map-AbC123.js": "export {}",
      "assets/assets/js/page-privacy-AbC123.js": "export {}",
    });
    expect(run(root).status).toBe(0);
  });

  it("with --expect-present, fails when the style guide's client entry is missing", () => {
    const root = fakeBuild({
      "assets/assets/app.js": SEAM_NEEDLES,
      "assets/assets/design.js": '"MAPCAIRN_DESIGN_GUIDE_MARKER"',
    });
    const result = run(root, "--expect-present");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("page-design");
  });

  it("with --expect-present, passes when the seam and the design guide are both there", () => {
    const root = fakeBuild({
      "assets/assets/app.js": SEAM_NEEDLES,
      "assets/assets/design.js": '"MAPCAIRN_DESIGN_GUIDE_MARKER"',
      "assets/assets/js/page-design-AbC123.js": "export {}",
    });
    const result = run(root, "--expect-present");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("test seam");
    expect(result.stdout).toContain("design guide");
  });

  it("with --expect-present, fails when any one needle of the seam is missing, and names it", () => {
    for (const missing of SEAM_NEEDLE_LIST) {
      const root = fakeBuild({
        "assets/assets/app.js": SEAM_NEEDLE_LIST.filter(
          (needle) => needle !== missing,
        ).join(" "),
        "assets/assets/design.js": '"MAPCAIRN_DESIGN_GUIDE_MARKER"',
      });
      const result = run(root, "--expect-present");
      expect(result.status, missing).toBe(1);
      expect(result.stderr).toContain(missing);
    }
  });

  it("with --expect-present, fails when the seam is missing", () => {
    const root = fakeBuild({
      "assets/assets/design.js": '"MAPCAIRN_DESIGN_GUIDE_MARKER"',
    });
    const result = run(root, "--expect-present");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("test seam");
  });

  it("with --expect-present, fails when the design guide is missing", () => {
    const root = fakeBuild({
      "assets/assets/app.js": SEAM_NEEDLES,
    });
    const result = run(root, "--expect-present");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("design guide");
  });
});
