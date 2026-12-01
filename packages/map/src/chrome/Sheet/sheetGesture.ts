// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** How far, in px, a press may move before it counts as a drag rather than a tap. */
export const DRAG_SLOP_PX = 4;

/** The window, in ms, over which release velocity is measured. */
export const VELOCITY_WINDOW_MS = 100;

/** Where the pointer was, and when, while a drag was live. */
export interface Sample {
  readonly time: number;
  readonly y: number;
}

/** The way an arrow key moves the sheet from its handle, or null for any other key. */
export function handleDirection(key: string): "up" | "down" | null {
  if (key === "ArrowUp") {
    return "up";
  }
  return key === "ArrowDown" ? "down" : null;
}

/**
 * Velocity in px/s from the oldest sample in the last
 * {@link VELOCITY_WINDOW_MS} to the release; positive when expanding. A
 * pointer held still for longer than the window releases at zero.
 */
export function releaseVelocity(
  samples: readonly Sample[],
  release: Sample,
): number {
  const first = samples.reduce(
    (oldest, sample) =>
      release.time - sample.time <= VELOCITY_WINDOW_MS &&
      sample.time < oldest.time
        ? sample
        : oldest,
    release,
  );
  const elapsed = release.time - first.time;
  return elapsed > 0 ? ((first.y - release.y) / elapsed) * 1000 : 0;
}
