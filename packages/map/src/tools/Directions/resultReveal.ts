// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { DirectionsState } from "./directionsSession";

/** What {@link revealResult} needs of the result's element. */
export interface Scrollable {
  /** Absent where the browser cannot scroll an element into view. */
  readonly scrollIntoView?: (options: ScrollIntoViewOptions) => void;
}

/** Whether a result or a failure is on show, which appears below the buttons that asked for it. */
export function resultShown(state: DirectionsState): boolean {
  return state.status === "done" || state.status === "error";
}

/**
 * Brings the result into view. It scrolls to the `start`, not the `nearest`:
 * the bottom sheet's scroll box is always full height and reaches below the
 * screen, so a result that is inside the box but off screen counts as already
 * in view. A person who prefers reduced motion gets a jump, not an animation.
 */
export function revealResult(
  element: Scrollable | null,
  reducedMotion: boolean,
): void {
  element?.scrollIntoView?.({
    block: "start",
    behavior: reducedMotion ? "auto" : "smooth",
  });
}
