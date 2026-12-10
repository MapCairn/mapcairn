// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { linkWorkspaceModules } from "../../../../scripts/workspaceModules.mjs";

/** Writes a package named `name` under `modules`, holding a file that says where it came from. */
function install(modules: string, name: string, origin: string): void {
  const folder = path.join(modules, name);
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, "origin.txt"), origin);
}

describe("linkWorkspaceModules", () => {
  let repo = "";
  let scratch = "";

  beforeEach(() => {
    repo = mkdtempSync(path.join(tmpdir(), "workspace-modules-repo-"));
    scratch = mkdtempSync(path.join(tmpdir(), "workspace-modules-scratch-"));
  });

  afterEach(() => {
    rmSync(repo, { recursive: true, force: true });
    rmSync(scratch, { recursive: true, force: true });
  });

  const originOf = (name: string): string =>
    readFileSync(
      path.join(scratch, "node_modules", name, "origin.txt"),
      "utf8",
    );

  it("links what the root and each workspace install, scoped names included", () => {
    install(path.join(repo, "node_modules"), "root-tool", "root");
    install(path.join(repo, "packages/a/node_modules"), "lit", "a");
    install(path.join(repo, "examples/b/node_modules/@scope"), "pkg", "b");
    install(path.join(repo, "sites/c/node_modules"), "vite", "c");
    linkWorkspaceModules(repo, scratch);
    expect(originOf("root-tool")).toBe("root");
    expect(originOf("lit")).toBe("a");
    expect(originOf("@scope/pkg")).toBe("b");
    expect(originOf("vite")).toBe("c");
  });

  it("takes the root's copy of a name that two folders install", () => {
    install(path.join(repo, "node_modules"), "shared", "root");
    install(path.join(repo, "packages/a/node_modules"), "shared", "a");
    linkWorkspaceModules(repo, scratch);
    expect(originOf("shared")).toBe("root");
  });

  it("skips hidden folders such as .bin and .cache", () => {
    install(path.join(repo, "node_modules"), ".bin", "bin");
    linkWorkspaceModules(repo, scratch);
    expect(existsSync(path.join(scratch, "node_modules", ".bin"))).toBe(false);
  });

  it("links only the names the caller wants", () => {
    install(path.join(repo, "node_modules"), "keep", "root");
    install(path.join(repo, "node_modules"), "drop", "root");
    linkWorkspaceModules(repo, scratch, (name: string) => name !== "drop");
    expect(existsSync(path.join(scratch, "node_modules", "keep"))).toBe(true);
    expect(existsSync(path.join(scratch, "node_modules", "drop"))).toBe(false);
  });

  it("copes with a repository that has no workspace folders", () => {
    expect(() => linkWorkspaceModules(repo, scratch)).not.toThrow();
  });
});
