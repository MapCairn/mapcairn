// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type ResolvedTheme,
  resolveTheme,
  type Services,
} from "@mapcairn/core";

/**
 * Shows the theme of one map, with no framework: the stored choice, or the
 * system's preference while the choice is `system`, applied through the theme
 * source now and again each time the theme it resolves to changes. Whoever
 * draws the map starts it once.
 *
 * @returns How to stop following the choice and the system.
 */
export function startTheme({
  settings,
  theme,
}: Pick<Services, "settings" | "theme">): () => void {
  let applied: ResolvedTheme | undefined;
  const apply = () => {
    const resolved = resolveTheme(settings.get().theme, theme.getSystemTheme());
    if (resolved === applied) {
      return;
    }
    applied = resolved;
    theme.apply(resolved);
  };
  apply();
  const stopSettings = settings.subscribe(apply);
  const stopSystem = theme.subscribe(apply);
  return () => {
    stopSettings();
    stopSystem();
  };
}
