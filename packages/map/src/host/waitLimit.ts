// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * How long a map view that is holding itself back waits for the private
 * elements before it says it could not start: long enough for their one small
 * file on a slow mobile link beside everything else a first visit loads, and
 * short enough that a request that never settles does not leave the page
 * waiting in silence.
 */
export const ELEMENTS_LOAD_TIMEOUT_MS = 30_000;

/**
 * Starts counting a wait. After `limitMs` it logs that the interface gave up
 * on part of itself and calls `onTooLong`, once.
 *
 * @param limitMs How long the wait may last, in milliseconds.
 * @param onTooLong Called when the wait has lasted `limitMs`.
 * @returns Stops the count, so nothing is said if the wait ends first.
 */
export function startWaitLimit(
  limitMs: number,
  onTooLong: () => void,
): () => void {
  const timer = setTimeout(() => {
    console.error(
      `MapCairn gave up on part of its interface after ${limitMs} ms.`,
    );
    onTooLong();
  }, limitMs);
  return () => clearTimeout(timer);
}
