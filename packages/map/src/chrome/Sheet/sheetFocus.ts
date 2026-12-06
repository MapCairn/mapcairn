// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * Everything that can take keyboard focus inside the sheet, in tab order,
 * apart from the focus sentinels.
 */
const TABBABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"]):not([data-focus-sentinel])',
].join(", ");

/** The controls in the sheet that Tab can reach, in order. One in content that is hidden is not among them. */
export function tabbableIn(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(TABBABLE)].filter(
    (control) => control.closest("[hidden]") === null,
  );
}

/**
 * Moves Tab and Shift+Tab around the ends of the sheet, so focus cannot
 * leave it. Returns true when it moved focus.
 */
export function loopFocus(container: HTMLElement, backwards: boolean): boolean {
  const tabbable = tabbableIn(container);
  const first = tabbable[0];
  const last = tabbable[tabbable.length - 1];
  if (!first || !last) {
    return false;
  }
  const index = tabbable.indexOf(
    container.ownerDocument.activeElement as HTMLElement,
  );
  if (backwards && index <= 0) {
    last.focus();
    return true;
  }
  if (!backwards && (index === -1 || index === tabbable.length - 1)) {
    first.focus();
    return true;
  }
  return false;
}

/**
 * Focuses the first or last control in the sheet. A focus sentinel calls it
 * when it receives focus.
 */
export function focusEnd(
  container: HTMLElement | null,
  end: "first" | "last",
): void {
  if (!container) {
    return;
  }
  const tabbable = tabbableIn(container);
  (end === "first" ? tabbable[0] : tabbable[tabbable.length - 1])?.focus();
}
