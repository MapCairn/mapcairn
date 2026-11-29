// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FocusTarget, SurfaceKind, SurfaceState } from "@mapcairn/core";

/** Where focus should move: a control, or the map region when `target` is null. */
export interface FocusReturn {
  readonly target: FocusTarget | null;
}

/** The tools a closing sheet goes back to, with where focus goes in each. */
const RESUMED_FOCUS: Readonly<Partial<Record<SurfaceKind, FocusTarget>>> = {
  measure: "measure",
  draw: "draw-shapes",
};

/** Whether closing the sheet went back to the tool it was opened over. */
function resumedTool({ surface, returnFocusTo }: SurfaceState): boolean {
  const resumed = RESUMED_FOCUS[surface];
  return resumed !== undefined && resumed === returnFocusTo;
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
      if (!pending || (state.surface !== "none" && !resumedTool(state))) {
        return undefined;
      }
      pending = false;
      return { target: state.returnFocusTo };
    },
  };
}
