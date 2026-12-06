// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/** Whether a wait has lasted long enough to be worth saying, with no framework. */
export interface WaitFeedback {
  /** Whether to show the line: true once the wait has lasted the delay, false the moment it ends. */
  readonly getSnapshot: () => boolean;
  /** Calls `listener` after each change to the snapshot. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Tells it whether something is being waited for. Telling it what it already knows does nothing. */
  readonly set: (waiting: boolean) => void;
  /** Stops a pending timer and forgets the wait, so a reader that comes back (an effect run again) can tell it afresh. Call it when the reader goes. */
  readonly dispose: () => void;
}

/**
 * Whether to show a line that says something is being waited for: true once it
 * has been waited for `delayMs`, and false again the moment it ends, so a quick
 * answer does not flash a line.
 */
export function createWaitFeedback(delayMs: number): WaitFeedback {
  let waiting = false;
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
      if (next === waiting) {
        return;
      }
      waiting = next;
      stopTimer();
      if (next) {
        timer = setTimeout(() => {
          timer = null;
          late = true;
          emit();
        }, delayMs);
        return;
      }
      if (late) {
        late = false;
        emit();
      }
    },
    dispose() {
      stopTimer();
      waiting = false;
      late = false;
    },
  };
}
