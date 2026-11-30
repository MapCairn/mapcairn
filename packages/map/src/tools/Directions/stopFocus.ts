// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** What {@link removeStopKeepingFocus} needs of the Stops heading. */
export interface Focusable {
  readonly focus: () => void;
}

/**
 * Removes a stop and moves focus to the Stops heading. The button that was
 * pressed goes with its row, and focus would fall back to the page, out of the
 * panel.
 */
export function removeStopKeepingFocus(
  removeStop: (id: string) => void,
  id: string,
  heading: Focusable | null,
): void {
  removeStop(id);
  heading?.focus();
}
