// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createSessionStore } from "../session/sessionPlumbing";

/**
 * How long a basemap stays marked unavailable before it is offered normally again.
 *
 * @internal
 */
export const UNAVAILABLE_FOR_MS = 5 * 60 * 1000;

/** Which basemaps are not working, and how to change that, with no framework. */
export interface BasemapAvailabilityStore {
  /** The ids of the basemaps that are not working right now; the same set until one changes. */
  readonly getSnapshot: () => ReadonlySet<string>;
  /** Calls `listener` after each change to the set. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /**
   * Marks a basemap unavailable. The mark lapses after
   * {@link UNAVAILABLE_FOR_MS}, so a provider that recovers returns without a
   * reload, and marking it again restarts that time.
   */
  readonly markUnavailable: (id: string) => void;
  /** Marks one basemap, or every basemap when no id is given, available again. */
  readonly clear: (id?: string) => void;
  /**
   * Drops the pending timers and ends the store: a basemap marked after this
   * stays available, and starts no timer. Call it when the map goes.
   */
  readonly dispose: () => void;
}

/** Makes the store for one map, with every basemap available. */
export function createBasemapAvailabilityStore(): BasemapAvailabilityStore {
  const store = createSessionStore<ReadonlySet<string>>(new Set());
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let disposed = false;

  function forget(id: string): void {
    clearTimeout(timers.get(id));
    timers.delete(id);
  }

  function remove(id: string): void {
    const current = store.getSnapshot();
    if (!current.has(id)) {
      return;
    }
    const next = new Set(current);
    next.delete(id);
    store.show(next);
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    markUnavailable(id) {
      if (disposed) {
        return;
      }
      forget(id);
      timers.set(
        id,
        setTimeout(() => {
          timers.delete(id);
          remove(id);
        }, UNAVAILABLE_FOR_MS),
      );
      const current = store.getSnapshot();
      if (!current.has(id)) {
        store.show(new Set(current).add(id));
      }
    },
    clear(id) {
      if (id !== undefined) {
        forget(id);
        remove(id);
        return;
      }
      for (const pending of [...timers.keys()]) {
        forget(pending);
      }
      if (store.getSnapshot().size > 0) {
        store.show(new Set());
      }
    },
    dispose() {
      disposed = true;
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    },
  };
}
