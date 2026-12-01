// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { scrollToTop } from "../../layers/reveal";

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
  if (heading.ownerDocument.activeElement === held) {
    heading.focus({ preventScroll: true });
  }
  scrollToTop(heading, reducedMotion);
}
