// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ResolvedTheme, ThemeChoice } from "../ports/settings";

/**
 * Turns the user's choice into the theme to show. "system" follows the
 * operating system; an explicit choice wins.
 * @remarks The inline bootstrap script holds a literal copy of this function;
 *   change both together (a test fails when they differ).
 */
export function resolveTheme(
  choice: ThemeChoice,
  systemTheme: ResolvedTheme,
): ResolvedTheme {
  return choice === "system" ? systemTheme : choice;
}

/**
 * Reads a stored value as a theme choice. Anything that is not exactly
 * "system", "light" or "dark" becomes "system".
 * @remarks The inline bootstrap script holds a literal copy of this function;
 *   change both together (a test fails when they differ).
 */
export function parseThemeChoice(raw: unknown): ThemeChoice {
  return raw === "light" || raw === "dark" ? raw : "system";
}
