// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { CHECK_MARK, type Snippet } from "./snippets";

/** The languages whose fences hold a command a page runs. */
const SHELL_LANGUAGES = new Set(["bash", "sh", "shell", "zsh", "console"]);

/** The start of an install command, and the packages after it. */
const INSTALL_COMMAND =
  /^\s*(?:npm\s+(?:install|i)|pnpm\s+add|yarn\s+add|bun\s+add)\b(.*)$/;

/** A MapCairn package name, without a version or a subpath. */
const PACKAGE_NAME = /@mapcairn\/[a-z0-9-]+/g;

/** The import or export that names a module. */
const MODULE_SPECIFIER =
  /(?:from\s+|import\s*\(\s*|^\s*import\s+|^\s*export\s+)["'](@mapcairn\/[^"']+)["']/gm;

/** The package a guide page uses when it gives no install line: the umbrella. */
export const DEFAULT_INSTALL = "@mapcairn/sdk";

/** The language and text of one fenced block. */
interface Fence {
  readonly language: string;
  readonly lines: readonly string[];
}

/** The fenced blocks of a page, in order. */
function fences(markdown: string): Fence[] {
  const found: Fence[] = [];
  const lines = markdown.split("\n");
  let index = 0;
  while (index < lines.length) {
    const open = /^\s*(`{3,}|~{3,})\s*([^\s`]*)/.exec(lines[index] ?? "");
    if (!open) {
      index += 1;
      continue;
    }
    const [, fence = "", language = ""] = open;
    const start = index + 1;
    index = start;
    while (index < lines.length && !(lines[index] ?? "").startsWith(fence)) {
      index += 1;
    }
    found.push({ language, lines: lines.slice(start, index) });
    index += 1;
  }
  return found;
}

/**
 * The MapCairn packages a page installs: every package named by an install
 * command in a shell fence. A page that gives no such command is held to
 * {@link DEFAULT_INSTALL}, the umbrella the guides start with.
 * @param markdown - The page's source.
 */
export function installedPackages(markdown: string): ReadonlySet<string> {
  const installed = new Set<string>();
  for (const { language, lines } of fences(markdown)) {
    if (!SHELL_LANGUAGES.has(language)) {
      continue;
    }
    for (const line of lines) {
      const command = INSTALL_COMMAND.exec(line);
      for (const [name] of command?.[1]?.matchAll(PACKAGE_NAME) ?? []) {
        installed.add(name);
      }
    }
  }
  return installed.size > 0 ? installed : new Set([DEFAULT_INSTALL]);
}

/** The package a module specifier belongs to: its name without a subpath. */
function packageOf(specifier: string): string {
  return `@mapcairn/${specifier.split("/")[1] ?? ""}`;
}

/** The line of the page a match in a snippet falls on. */
function lineOf(snippet: Snippet, offset: number): number {
  const before = snippet.code.slice(0, offset);
  return snippet.line + (before.match(/\n/g)?.length ?? 0);
}

/**
 * One finding for each package that a page's checked `ts` or `tsx` snippet
 * imports but the page's install line does not list. A package imported twice
 * in one snippet is reported once.
 * @param page - The page's path from the docs folder, used in reports.
 * @param markdown - The page's source, which holds its install line.
 * @param snippets - The page's blocks, from `extractSnippets`.
 */
export function installFindings(
  page: string,
  markdown: string,
  snippets: readonly Snippet[],
): string[] {
  const installed = installedPackages(markdown);
  return snippets.flatMap((snippet) => {
    if (snippet.mark !== CHECK_MARK) {
      return [];
    }
    const reported = new Set<string>();
    return [...snippet.code.matchAll(MODULE_SPECIFIER)].flatMap((match) => {
      const specifier = match[1] ?? "";
      const name = packageOf(specifier);
      if (installed.has(name) || reported.has(name)) {
        return [];
      }
      reported.add(name);
      return [
        `${page}:${lineOf(snippet, match.index ?? 0)} imports ${name}, which the page does not install.`,
      ];
    });
  });
}
