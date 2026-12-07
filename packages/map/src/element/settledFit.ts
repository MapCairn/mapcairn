// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Bounds } from "@mapcairn/core";
import type { ChromeSession } from "../chrome/MapChrome/chromeSession";

/** What a fit that settles with the chrome needs of the chrome's session. */
export type FitSession = Pick<ChromeSession, "getState" | "subscribe">;

/** Fits the map to a box, as it is now. */
export type ApplyFit = (bounds: Bounds) => void;

/** A fit that follows a toolbar that is still arriving. */
export interface SettledFit {
  /** Fits now, and once more if the bottom-centre slot moves in the next frames. A call replaces the one before. */
  readonly fit: (bounds: Bounds) => void;
  /** Drops a fit that is still watching, as the map goes. */
  readonly cancel: () => void;
}

/** Runs `run` after `count` (at least one) animation frames, and returns how to cancel it. */
function afterFrames(count: number, run: () => void): () => void {
  let waiting = 0;
  const step = (left: number): void => {
    waiting = requestAnimationFrame(left > 1 ? () => step(left - 1) : run);
  };
  step(count);
  return () => cancelAnimationFrame(waiting);
}

/**
 * Fits the map clear of the chrome as it is now, and fits once more if the
 * bottom-centre slot moves within `frames` animation frames. A caller that has
 * just asked the interface to change (the palette opens Draw as it shows a
 * shape) fits before the toolbar is drawn or while it is still taking its
 * height, and the second fit keeps clear of what ends up there. Frames pause
 * in a background tab, so a refit waits there until they run.
 */
export function createSettledFit(
  session: FitSession,
  apply: ApplyFit,
  frames: number,
): SettledFit {
  let stop: (() => void) | undefined;
  const cancel = (): void => {
    stop?.();
    stop = undefined;
  };
  return {
    cancel,
    fit: (bounds) => {
      cancel();
      const fittedAt = session.getState().toolbarTop;
      apply(bounds);
      const unsubscribe = session.subscribe(() => {
        if (session.getState().toolbarTop === fittedAt) {
          return;
        }
        cancel();
        apply(bounds);
      });
      const stopFrames = afterFrames(frames, cancel);
      stop = () => {
        unsubscribe();
        stopFrames();
      };
    },
  };
}
