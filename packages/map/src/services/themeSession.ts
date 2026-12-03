// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type ResolvedTheme,
  resolveTheme,
  type Services,
  type ThemeChoice,
} from "@mapcairn/core";
import { memoLast } from "../lit/memoLast";

/** The theme the person chose and the one it comes to. */
export interface ThemeSnapshot {
  readonly choice: ThemeChoice;
  /** The choice, or the system's theme while the choice is `system`. */
  readonly resolved: ResolvedTheme;
}

/** The theme of one map: read by any number of readers, applied by one start. */
export interface ThemeSession {
  /** The choice and the theme it resolves to now. The same object until one of them changes. */
  readonly getSnapshot: () => ThemeSnapshot;
  /** Calls the listener when the choice or the resolved theme changes. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /**
   * Applies the resolved theme to the document now, and again each time it
   * changes. Whoever draws the map starts it once. Returns how to stop.
   */
  readonly start: () => () => void;
}

/**
 * The theme a map shows, from the stored choice and the system's preference,
 * with no framework. Reading it never applies anything: a map applies its
 * theme once, with `start`, however many parts read it.
 */
export function createThemeSession({
  settings,
  theme,
}: Pick<Services, "settings" | "theme">): ThemeSession {
  const memo = memoLast<ThemeSnapshot>();
  const getSnapshot = (): ThemeSnapshot => {
    const choice = settings.get().theme;
    const resolved = resolveTheme(choice, theme.getSystemTheme());
    return memo([choice, resolved], () => ({ choice, resolved }));
  };
  const subscribe = (listener: () => void): (() => void) => {
    let seen = getSnapshot();
    const notify = () => {
      const next = getSnapshot();
      if (next === seen) {
        return;
      }
      seen = next;
      listener();
    };
    const stopSettings = settings.subscribe(notify);
    const stopSystem = theme.subscribe(notify);
    return () => {
      stopSettings();
      stopSystem();
    };
  };
  const start = (): (() => void) => {
    let applied: ResolvedTheme | undefined;
    const apply = () => {
      const { resolved } = getSnapshot();
      if (resolved === applied) {
        return;
      }
      applied = resolved;
      theme.apply(resolved);
    };
    apply();
    return subscribe(apply);
  };
  return { getSnapshot, subscribe, start };
}
