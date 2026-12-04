// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * Reloads the page in full. `history.go(0)` does what `location.reload()`
 * does, and this adapter is where the browser's location and history may be
 * reached.
 */
export function reloadPage(): void {
  window.history.go(0);
}
