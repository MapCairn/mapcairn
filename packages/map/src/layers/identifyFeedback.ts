// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * How long a lookup may run before the interface says it is waiting. An
 * answer that comes sooner shows nothing, so a quick tap does not flash a
 * line.
 */
export const IDENTIFY_FEEDBACK_MS = 400;

/** The "Looking up what is here" line's timing, with no framework. */
export interface IdentifyFeedback {
  /** Whether to show the line: true once the lookup has run for {@link IDENTIFY_FEEDBACK_MS}, false the moment it ends. */
  readonly getSnapshot: () => boolean;
  /** Calls `listener` after each change to the snapshot. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Tells it whether a lookup is running (see `DataLayers.identifying`). Telling it what it already knows does nothing. */
  readonly set: (identifying: boolean) => void;
  /** Stops a pending timer and forgets the lookup, so a reader that comes back (an effect run again) can tell it afresh. Call it when the reader goes. */
  readonly dispose: () => void;
}

/**
 * Whether to show the "Looking up what is here" line: true once `identifying`
 * (see `DataLayers.identifying`) has been true for {@link IDENTIFY_FEEDBACK_MS},
 * and false again the moment it ends. The line is for the eye only. The
 * lookup's result is said once, when it arrives, so nothing is announced
 * while waiting: a message at the delay would be coalesced with the result.
 */
export function createIdentifyFeedback(): IdentifyFeedback {
  let identifying = false;
  let late = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<() => void>();

  const emit = () => {
    for (const listener of [...listeners]) {
      listener();
    }
  };
  const stopTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return {
    getSnapshot: () => late,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(next) {
      if (next === identifying) {
        return;
      }
      identifying = next;
      stopTimer();
      if (next) {
        timer = setTimeout(() => {
          timer = null;
          late = true;
          emit();
        }, IDENTIFY_FEEDBACK_MS);
        return;
      }
      if (late) {
        late = false;
        emit();
      }
    },
    dispose() {
      stopTimer();
      identifying = false;
      late = false;
    },
  };
}
