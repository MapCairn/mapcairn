// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** A snapshot that is replaced as a whole, and the listeners told of each replacement. */
export interface SessionStore<Snapshot> {
  /** The current snapshot; the same object until `show` replaces it. */
  readonly getSnapshot: () => Snapshot;
  /** Calls `listener` after each `show`. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Replaces the snapshot, then tells a copy of the listeners, whether or not it differs. */
  readonly show: (next: Snapshot) => void;
}

/**
 * Holds a session's snapshot and its listeners. A listener that unsubscribes
 * or subscribes during a change does not alter who hears that change, because
 * the listeners are copied before they are called. A session that wants to skip
 * a change that changes nothing checks before it calls `show`.
 */
export function createSessionStore<Snapshot>(
  initial: Snapshot,
): SessionStore<Snapshot> {
  const listeners = new Set<() => void>();
  let snapshot = initial;
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    show(next) {
      snapshot = next;
      for (const listener of [...listeners]) {
        listener();
      }
    },
  };
}

/** The one request a session has in flight, as an `AbortController` that a newer request replaces. */
export interface Abortable {
  /** Aborts the current controller, if any. The next call to `next` starts afresh. */
  readonly abort: () => void;
  /**
   * Aborts the current controller and returns a new one as the current. A
   * request keeps its own controller and checks `signal.aborted` to see that
   * it was replaced or cancelled.
   */
  readonly next: () => AbortController;
}

/** Makes an {@link Abortable} with nothing in flight. */
export function createAbortable(): Abortable {
  let current: AbortController | null = null;
  function abort(): void {
    current?.abort();
    current = null;
  }
  return {
    abort,
    next() {
      abort();
      current = new AbortController();
      return current;
    },
  };
}
