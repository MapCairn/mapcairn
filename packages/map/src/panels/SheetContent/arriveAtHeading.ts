// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { scrollToTop } from "../../layers/reveal";

/**
 * Whether focus is still where it was when the move was asked for. A control
 * that had focus and has since left the page, because the content drew other
 * parts, has not been moved by anyone: focus fell to the page and is free.
 */
function focusUnmoved(heading: HTMLElement, held: Element | null): boolean {
  const { activeElement, body } = heading.ownerDocument;
  if (activeElement === held) {
    return true;
  }
  return held?.isConnected === false && activeElement === body;
}

/**
 * Brings the section a sheet opened on into view. Its heading takes focus only
 * while focus is still where it was when the move was asked for: whatever has
 * moved it since, such as a sheet that focuses its title as it opens, keeps it.
 * The heading scrolls to the top either way.
 *
 * @param heading The section's heading, or null for a section that is not drawn.
 * @param held What had focus when the move was asked for.
 * @param reducedMotion Whether the person prefers no animated scroll.
 */
export function arriveAtHeading(
  heading: HTMLElement | null,
  held: Element | null,
  reducedMotion: boolean,
): void {
  if (heading === null) {
    return;
  }
  if (focusUnmoved(heading, held)) {
    heading.focus({ preventScroll: true });
  }
  scrollToTop(heading, reducedMotion);
}
