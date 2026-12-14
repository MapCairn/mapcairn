// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ResolvedTheme } from "../ports/settings";
import type { ThemeSource } from "../ports/theme";

/**
 * A scripted {@link ThemeSource}.
 *
 * How to script it: pass the starting system theme (light by default) and
 * call `setSystemTheme(theme)` to change it. Subscribers are notified only
 * when the theme actually changes, like a media query. `apply` notifies
 * nobody; it records the theme in `appliedTheme` (null until first applied)
 * and every call in `applyCalls`.
 */
export class FakeThemeSource implements ThemeSource {
  /**
   * Every theme passed to `apply`, in order.
   *
   * @beta
   */
  readonly applyCalls: ResolvedTheme[] = [];

  #systemTheme: ResolvedTheme;
  readonly #listeners = new Set<(theme: ResolvedTheme) => void>();

  constructor(systemTheme: ResolvedTheme = "light") {
    this.#systemTheme = systemTheme;
  }

  /**
   * The last theme passed to `apply`, or null if none has been.
   *
   * @beta
   */
  get appliedTheme(): ResolvedTheme | null {
    return this.applyCalls.at(-1) ?? null;
  }

  /**
   * Changes the system theme and notifies subscribers if it differs.
   *
   * @beta
   */
  setSystemTheme(theme: ResolvedTheme): void {
    if (theme === this.#systemTheme) {
      return;
    }
    this.#systemTheme = theme;
    for (const listener of [...this.#listeners]) {
      listener(theme);
    }
  }

  /** The system theme as scripted, light until `setSystemTheme` changes it. */
  getSystemTheme(): ResolvedTheme {
    return this.#systemTheme;
  }

  /** Calls the listener when `setSystemTheme` changes the theme. Returns the function that unsubscribes. */
  subscribe(listener: (theme: ResolvedTheme) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** Records the theme in `appliedTheme` and `applyCalls`. It notifies nobody. */
  apply(theme: ResolvedTheme): void {
    this.applyCalls.push(theme);
  }
}
