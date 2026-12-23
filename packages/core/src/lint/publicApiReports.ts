// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Readers of the public API reports (`packages/*\/api`), for the tests that keep
 * a README true to what a package exports: a name a README imports must be one
 * its entry point exports, and a prop it passes one the component's props
 * interface declares. The reports are committed and `pnpm run api:check` keeps
 * them current, so they say what an outside app can import. `core` touches no
 * file, so the test that calls these gives each the function that reads a
 * report.
 */

/** Reads a file of the repository by its path from the root, or returns undefined when there is none. */
export type ReadReport = (file: string) => string | undefined;

/**
 * The umbrella package. Its own reports only say `export * from` another
 * package, so its root stands for the three packages it re-exports and each
 * subpath for the package it mirrors.
 */
const UMBRELLA = "@mapcairn/sdk";
/** The packages the umbrella's root re-exports. */
const RE_EXPORTED = ["core", "map", "theme"] as const;

/** The report files that describe an entry point, relative to the repository. */
function reportFiles(specifier: string): string[] {
  if (specifier === UMBRELLA) {
    return RE_EXPORTED.flatMap((pkg) => reportFiles(`@mapcairn/${pkg}`));
  }
  if (specifier === `${UMBRELLA}/browser`) {
    // The bundle is the umbrella's own code, so its report is the umbrella's.
    return ["packages/sdk/api/browser.api.md"];
  }
  if (specifier === `${UMBRELLA}/browser-services`) {
    // The map package is only at the root, so its other entry point is there too.
    return reportFiles("@mapcairn/map/browser-services");
  }
  if (specifier.startsWith(`${UMBRELLA}/`)) {
    return reportFiles(`@mapcairn/${specifier.slice(UMBRELLA.length + 1)}`);
  }
  const [, name = "", ...rest] = /^@mapcairn\/([^/]+)(?:\/(.+))?$/.exec(
    specifier,
  ) ?? ["", "", ""];
  const subpath = rest.join("");
  return name === ""
    ? []
    : [`packages/${name}/api/${subpath === "" ? "index" : subpath}.api.md`];
}

/** The text of every report that describes an entry point. An entry point with none has an empty text. */
function reportText(read: ReadReport, specifier: string): string {
  return reportFiles(specifier)
    .map((file) => read(file) ?? "")
    .join("\n");
}

/** The names an API report exports, from its `export` declarations and `export { ... }` lists. */
function exportedNames(report: string): Set<string> {
  const names = new Set<string>();
  for (const match of report.matchAll(
    /^export (?:declare )?(?:abstract )?(?:function|const|let|class|interface|type|enum|namespace) (\w+)/gm,
  )) {
    names.add(match[1] ?? "");
  }
  for (const match of report.matchAll(/^export \{([^}]*)\}/gm)) {
    for (const part of (match[1] ?? "").split(",")) {
      const name = part.trim().replace(/^type\s+/, "");
      const exposed = name.split(/\s+as\s+/).at(-1) ?? "";
      if (exposed !== "") {
        names.add(exposed);
      }
    }
  }
  return names;
}

/** Whether the entry point's API report exports `name`. */
export function isPublicExport(
  read: ReadReport,
  specifier: string,
  name: string,
): boolean {
  return exportedNames(reportText(read, specifier)).has(name);
}

/**
 * Whether the entry point's API report tags `name` `@internal`: exported only
 * because a barrel or another package reaches it, and not supported, so an
 * outside app that imports it has no promise to rely on. A name the report
 * does not export is not internal.
 */
export function isInternalExport(
  read: ReadReport,
  specifier: string,
  name: string,
): boolean {
  if (!/^\w+$/.test(name)) {
    return false;
  }
  const declaration = new RegExp(
    `((?:^//[^\\n]*\\n)+)export (?:declare )?(?:abstract )?(?:function|const|let|class|interface|type|enum|namespace) ${name}\\b`,
    "m",
  ).exec(reportText(read, specifier));
  return /^\/\/ @internal\b/m.test(declaration?.[1] ?? "");
}

/**
 * The props a component's `<Name>Props` interface declares in the entry
 * point's report, or undefined when the report has no such interface. It reads
 * the members the interface itself declares: a prop it inherits from another
 * interface, and one written as a quoted name, is not seen, so the check can
 * reject a prop that exists (a false rejection) and never accepts one that does
 * not.
 */
export function declaredProps(
  read: ReadReport,
  specifier: string,
  component: string,
): ReadonlySet<string> | undefined {
  const report = reportText(read, specifier);
  const block = new RegExp(
    `^export interface ${component}Props\\b[^{]*\\{\\n([\\s\\S]*?)^\\}`,
    "m",
  ).exec(report);
  if (!block) {
    return undefined;
  }
  return new Set(
    [...(block[1] ?? "").matchAll(/^ {4}(?:readonly )?(\w+)\??[:(<]/gm)].map(
      (match) => match[1] ?? "",
    ),
  );
}
