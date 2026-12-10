// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, mkdirSync, readdirSync, symlinkSync } from "node:fs";
import path from "node:path";

/** The folders that hold workspace packages, as `pnpm-workspace.yaml` lists them. */
const WORKSPACE_PARENTS = ["packages", "examples", "sites"];

/**
 * The names a folder's `node_modules` installs, scoped ones as `@scope/name`.
 * Hidden entries (`.bin`, `.cache`) are not packages.
 *
 * @param {string} modules A `node_modules` folder, which may not exist.
 * @returns {string[]}
 */
function installedNames(modules) {
  if (!existsSync(modules)) {
    return [];
  }
  return readdirSync(modules, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".")) {
      return [];
    }
    if (!entry.name.startsWith("@")) {
      return [entry.name];
    }
    return readdirSync(path.join(modules, entry.name)).map(
      (member) => `${entry.name}/${member}`,
    );
  });
}

/**
 * The `node_modules` folders of the repository root and of every workspace
 * package, root first.
 *
 * @param {string} repo The repository's folder.
 * @returns {string[]}
 */
function workspaceModulesFolders(repo) {
  const packages = WORKSPACE_PARENTS.flatMap((parent) => {
    const folder = path.join(repo, parent);
    if (!existsSync(folder)) {
      return [];
    }
    return readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(folder, entry.name));
  });
  return [repo, ...packages].map((folder) => path.join(folder, "node_modules"));
}

/**
 * Gives a throwaway project a `node_modules` that links every package any
 * workspace of the repository installs, the way an app that installs them all
 * would see them. The strict layout links a package only into the
 * `node_modules` of the workspace that declares it, so a scratch project
 * outside the workspaces finds nothing without this. A name that two
 * workspaces install resolves to the first, root first.
 *
 * @param {string} repo The repository's folder.
 * @param {string} scratch The throwaway project's folder.
 * @param {(name: string) => boolean} [wanted] Which package names to link; all by default.
 */
export function linkWorkspaceModules(repo, scratch, wanted = () => true) {
  const linked = new Set();
  for (const modules of workspaceModulesFolders(repo)) {
    for (const name of installedNames(modules)) {
      if (linked.has(name) || !wanted(name)) {
        continue;
      }
      linked.add(name);
      const link = path.join(scratch, "node_modules", name);
      mkdirSync(path.dirname(link), { recursive: true });
      symlinkSync(path.join(modules, name), link, "junction");
    }
  }
}
