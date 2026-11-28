// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** Whether every member is the same one. */
function sameMembers<State extends object>(a: State, b: State): boolean {
  return (Object.keys(b) as (keyof State)[]).every((key) =>
    Object.is(a[key], b[key]),
  );
}

/**
 * A state worked out by `read`, kept until a `refresh` finds a member that
 * changed, so it can be read with React's `useSyncExternalStore`.
 *
 * @remarks `subscribe` only adds the listener: it starts nothing and never
 *   calls it, so a listener that throws cannot leave `subscribe` half done
 *   with no way to unsubscribe.
 */
export function createStore<State extends object>(read: () => State) {
  let state = read();
  const listeners = new Set<() => void>();
  return {
    getState: (): State => state,
    subscribe: (listener: () => void): (() => void) => {
      const entry = () => listener();
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
    refresh: (): void => {
      const next = read();
      if (sameMembers(state, next)) {
        return;
      }
      state = next;
      for (const listener of [...listeners]) {
        listener();
      }
    },
  };
}
