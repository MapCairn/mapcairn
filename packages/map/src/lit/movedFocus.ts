// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FocusClaim } from "./focusClaim";

/**
 * Keeps the focus on a control of a list whose rows change places. A browser
 * blurs a node that is moved, so after a draw that leaves focus with nothing
 * it goes back to the control that had it. A person who moved on, or a control
 * whose row left the list, is left alone. The element wraps its draw with
 * {@link MovedFocus.during} and calls {@link MovedFocus.settle} after it.
 */
export class MovedFocus {
  readonly #claim = new FocusClaim();
  #last: HTMLElement | null = null;

  /** Something in the list took focus. */
  readonly gained = (event: FocusEvent): void => {
    this.#last = event.target as HTMLElement;
    this.#claim.gained();
  };

  /** Something in the list lost focus. */
  readonly lost = (): void => this.#claim.lost();

  /** Runs the drawing that may move the rows. */
  during(draw: () => void): void {
    this.#claim.during(draw);
  }

  /** Hands the focus back where the draw took it away. */
  settle(list: HTMLElement): void {
    const handBack = this.#claim.settle(false);
    if (handBack && this.#last?.isConnected) {
      this.#last.focus({ preventScroll: true });
    }
    if (list.contains(document.activeElement)) {
      this.#claim.gained();
    }
  }
}
