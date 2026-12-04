// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** One thing an element or a session holds while it needs it. */
export interface HeldWhile {
  /**
   * Holds what `start` starts for as long as `key` stays the same. A new key
   * stops what is held and starts again, and a null key only stops it.
   *
   * @param start Starts a listener, a timer or an observer, and returns the
   *   function that stops it.
   */
  sync(key: unknown, start: () => () => void): void;
  /** Stops what is held, if anything is. */
  stop(): void;
}

/**
 * Holds a listener, a timer or an observer only while it is wanted: it is
 * released when the key changes and when it is released itself. Keys are
 * compared with `Object.is`.
 */
export function heldWhile(): HeldWhile {
  let held: { readonly key: unknown; readonly release: () => void } | undefined;
  const stop = () => {
    const release = held?.release;
    held = undefined;
    release?.();
  };
  return {
    sync(key, start) {
      if (held !== undefined && Object.is(held.key, key)) {
        return;
      }
      stop();
      if (key !== null) {
        held = { key, release: start() };
      }
    },
    stop,
  };
}
