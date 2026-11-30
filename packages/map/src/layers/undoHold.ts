// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { UndoHolder } from "./useDataLayers";

/**
 * When the countdown to an Undo offer's expiry waits. It waits while a mouse
 * is over the status and while keyboard focus is inside it, each held and
 * released on its own, and both are let go when the status goes. A tap is not
 * a hover: a touch screen reports one as the pointer entering, and nothing
 * then reports it leaving.
 */
export class UndoHold {
  readonly #hold: (by: UndoHolder) => void;
  readonly #release: (by: UndoHolder) => void;

  /**
   * @param hold Pauses the countdown for a holder (`DataLayers.holdUndo`).
   * @param release Lets a holder go (`DataLayers.releaseUndo`).
   */
  constructor(
    hold: (by: UndoHolder) => void,
    release: (by: UndoHolder) => void,
  ) {
    this.#hold = hold;
    this.#release = release;
  }

  /** The pointer entered the status. */
  pointerEnter(pointerType: string): void {
    if (pointerType !== "touch") {
      this.#hold("pointer");
    }
  }

  /** The pointer left the status. */
  pointerLeave(pointerType: string): void {
    if (pointerType !== "touch") {
      this.#release("pointer");
    }
  }

  /**
   * Focus went inside the status. Only a keyboard user's focus holds the
   * countdown. After a click the focus hand-off gives Undo focus too, without
   * the focus ring, and a mouse or touch user who has moved on must not be
   * left with a status that never goes.
   *
   * @param focusVisible Whether the element that took focus matches `:focus-visible`.
   */
  focusIn(focusVisible: boolean): void {
    if (focusVisible) {
      this.#hold("focus");
    }
  }

  /** Focus left the status. */
  focusOut(): void {
    this.#release("focus");
  }

  /** The status is going: lets go of both holds. */
  dispose(): void {
    this.#release("pointer");
    this.#release("focus");
  }
}
