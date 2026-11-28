// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FocusTarget, SurfaceState } from "@mapcairn/core";

/** Where focus should move: a control, or the map region when `target` is null. */
export interface FocusReturn {
  readonly target: FocusTarget | null;
}

/** Whether closing the sheet went back to the measurement it was opened over. */
function resumedMeasuring({ surface, returnFocusTo }: SurfaceState): boolean {
  return surface === "measure" && returnFocusTo === "measure";
}

/**
 * Remembers that the person closed a surface, and answers once, after it has
 * closed, which control focus goes back to. A surface that closes because
 * another opened leaves focus where it is.
 */
export function createFocusReturn() {
  let pending = false;
  return {
    /** Call before closing `state`'s surface because the person asked to. */
    expect: (state: SurfaceState): void => {
      if (state.surface !== "none") {
        pending = true;
      }
    },
    take: (state: SurfaceState): FocusReturn | undefined => {
      if (!pending || (state.surface !== "none" && !resumedMeasuring(state))) {
        return undefined;
      }
      pending = false;
      return { target: state.returnFocusTo };
    },
  };
}
