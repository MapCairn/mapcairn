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
  "details > summary:first-of-type",
  '[tabindex]:not([tabindex="-1"]):not([data-focus-sentinel])',
].join(", ");

/** Whether a closed disclosure hides the control: it is inside one, and is not its summary. */
function inClosedDetails(control: HTMLElement): boolean {
  const closed = control.closest<HTMLElement>("details:not([open])");
  if (closed === null) {
    return false;
  }
  if (control.parentElement !== closed || control.tagName !== "SUMMARY") {
    return true;
  }
  return closed.parentElement !== null && inClosedDetails(closed.parentElement);
}

/** The controls in the sheet that Tab can reach, in order. One in content that is hidden, or in a disclosure that is closed, is not among them. */
export function tabbableIn(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(TABBABLE)].filter(
    (control) =>
      control.closest("[hidden]") === null && !inClosedDetails(control),
  );
}

/**
 * Moves Tab and Shift+Tab around the ends of the sheet, so focus cannot
 * leave it. While another control follows that way, Tab is the browser's.
 * Returns true when it moved focus.
 */
export function loopFocus(container: HTMLElement, backwards: boolean): boolean {
  const tabbable = tabbableIn(container);
  const first = tabbable[0];
  const last = tabbable[tabbable.length - 1];
  if (!first || !last) {
    return false;
  }
  // Focus can be on something Tab does not reach, such as a heading.
  const active = container.ownerDocument.activeElement;
  const way = backwards
    ? Node.DOCUMENT_POSITION_PRECEDING
    : Node.DOCUMENT_POSITION_FOLLOWING;
  const goesOn = tabbable.some(
    (control) => ((active?.compareDocumentPosition(control) ?? 0) & way) !== 0,
  );
  if (goesOn) {
    return false;
  }
  (backwards ? last : first).focus();
  return true;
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

/** The room kept between a control that took focus and the edge of the part of the sheet that shows, in pixels. */
export const FOCUS_MARGIN_PX = 16;

/**
 * The room kept while the sheet's "more below" cue shows: the cue (24 px), the
 * gap under it and one above it, and a focus ring, so a control stops clear of it.
 */
export const CUE_FOCUS_MARGIN_PX = 44;

/** Whether the scroller says it has more below, which is when its cue shows. */
function cueShows(scroller: HTMLElement): boolean {
  const more = scroller.dataset.scrollMore;
  return more === "below" || more === "both";
}

/**
 * Scrolls a control that took focus up into the part of the sheet that shows.
 * Below its detent a sheet is full height moved down, so a browser, which
 * scrolls a focused control into view only within the page, sees one under
 * the fold as in view. A soft keyboard hides the foot of the page in the same
 * way.
 *
 * @param scroller - The sheet's scrolling content.
 * @param control - The control that took focus.
 * @param hiddenBelow - How much of the foot of the sheet is off screen, in pixels.
 * @param viewportBottom - The lowest edge a person can see, in the same
 *   coordinates as `getBoundingClientRect`: the visual viewport's, which a soft
 *   keyboard shortens. No limit by default.
 */
export function scrollIntoSight(
  scroller: HTMLElement,
  control: HTMLElement,
  hiddenBelow: number,
  viewportBottom = Number.POSITIVE_INFINITY,
): void {
  const area = scroller.getBoundingClientRect();
  const visibleBottom = Math.min(area.bottom - hiddenBelow, viewportBottom);
  if (visibleBottom >= area.bottom) {
    return;
  }
  const box = control.getBoundingClientRect();
  const margin = cueShows(scroller) ? CUE_FOCUS_MARGIN_PX : FOCUS_MARGIN_PX;
  const overshoot = box.bottom - (visibleBottom - margin);
  const room = Math.max(box.top - area.top, 0);
  if (overshoot > 0) {
    scroller.scrollTop += Math.min(overshoot, room);
  }
}
