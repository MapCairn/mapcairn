// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** What {@link actKeepingFocus} needs of the control that takes the focus. */
export interface Focusable {
  readonly focus: () => void;
}

/**
 * Runs an action that takes the pressed button away (a removed stop's row,
 * Cancel, Try again or Clear directions) and moves focus to a control that
 * stays. Focus would otherwise fall back to the page, out of the panel.
 */
export function actKeepingFocus(
  action: () => void,
  target: Focusable | null,
): void {
  action();
  target?.focus();
}
