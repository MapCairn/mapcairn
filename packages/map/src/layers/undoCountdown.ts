// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { UndoOffer } from "./layerTypes";

/**
 * How long the Undo after turning layers off stays on offer, in milliseconds.
 * It is not shorter than a status message's shortest stay, so there is time to
 * read it and to reach Undo by keyboard.
 */
export const UNDO_TIMEOUT_MS = 10_000;

/**
 * The countdown to an Undo offer's expiry. It counts from when the offer is
 * made, waits while the offer is held (see `UndoHold`) and starts again from
 * the full wait when it is let go. It belongs to the data layers, not to the
 * status that shows the offer: that unmounts when the sheet closes, and a
 * stale offer must not be there when it opens again.
 */
export class UndoCountdown {
  readonly #expire: (offer: UndoOffer) => void;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #disposed = false;

  /** @param expire Called with the offer when its time is up. */
  constructor(expire: (offer: UndoOffer) => void) {
    this.#expire = expire;
  }

  /**
   * Follows the offer and whether it is held: the previous wait is dropped,
   * and a new one starts for an offer that is not held. With no offer, or one
   * that is held, nothing counts.
   */
  sync(offer: UndoOffer | null, held: boolean): void {
    this.#stop();
    if (!offer || held || this.#disposed) {
      return;
    }
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      this.#expire(offer);
    }, UNDO_TIMEOUT_MS);
  }

  /** Stops the countdown for good: it can no longer be armed. */
  dispose(): void {
    this.#disposed = true;
    this.#stop();
  }

  #stop(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }
}
