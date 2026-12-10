// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/** The `prefers-color-scheme` query the manager and the preview follow. */
export const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

/** Whether the system prefers a dark colour scheme now. */
export function systemPrefersDark(): boolean {
  return window.matchMedia(DARK_SCHEME_QUERY).matches;
}

/** Calls `listener` whenever the system colour scheme changes. */
export function onSystemSchemeChange(
  listener: (prefersDark: boolean) => void,
): void {
  window.matchMedia(DARK_SCHEME_QUERY).addEventListener("change", (event) => {
    listener(event.matches);
  });
}
