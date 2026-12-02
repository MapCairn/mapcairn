// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { UndoOffer } from "./layerTypes";

/** What can hold the countdown to an Undo offer's expiry: the pointer over its status, or focus inside it. */
export type UndoHolder = "pointer" | "focus";

/**
 * How long the Undo after turning layers off stays on offer, in milliseconds.
 * It is not shorter than a status message's shortest stay, so there is time to
 * read it and to reach Undo by keyboard.
 */
export const UNDO_TIMEOUT_MS = 10_000;

/**
 * Starts the wait for an Undo offer to expire and calls `expire` with the offer
 * once, when `UNDO_TIMEOUT_MS` has passed. Returns a function that stops the
 * wait. The data layers hold the countdown, not the status that shows the
 * offer: that unmounts when the sheet closes, and a stale offer must not be
 * there when it opens again.
 */
export function startUndoCountdown(
  offer: UndoOffer,
  expire: (offer: UndoOffer) => void,
): () => void {
  const timer = setTimeout(() => expire(offer), UNDO_TIMEOUT_MS);
  return () => clearTimeout(timer);
}
