// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * Whether something that is about to leave the page had focus, so a part can
 * hand focus on and leave someone who has moved elsewhere alone. A private
 * element uses it where a button goes while the person is on it: a turn-off
 * button that Undo replaces, Try again when the catalogue recovers and Try
 * again when the language loads. It wraps the element's draw with
 * {@link FocusClaim.during}, and decides for itself when the thing is gone.
 */
export class FocusClaim {
  #had = false;
  #drawing = false;

  /** The thing took focus. */
  gained(): void {
    this.#had = true;
  }

  /**
   * The thing lost focus. A person moving on ends the claim. A blur that
   * comes inside {@link FocusClaim.during} is the focused thing being taken
   * off the page, which a browser reports while it is still on it, and the
   * claim follows it.
   */
  lost(): void {
    if (!this.#drawing) {
      this.#had = false;
    }
  }

  /** Runs the drawing that may take the focused thing off the page. */
  during(draw: () => void): void {
    this.#drawing = true;
    try {
      draw();
    } finally {
      this.#drawing = false;
    }
  }

  /**
   * Takes the claim, once: whether focus should be handed on, which is when
   * the thing had it (or `alsoMine`, a press that a browser gave no focus) and
   * focus has been left with nothing. The claim is spent either way.
   *
   * @param alsoMine Whether the thing counts as having had focus anyway.
   * @param active Where focus is now. Defaults to the page's.
   */
  settle(
    alsoMine: boolean,
    active: () => Element | null = () => document.activeElement,
  ): boolean {
    const mine = this.#had || alsoMine;
    this.#had = false;
    const focused = active();
    return mine && (focused === null || focused === document.body);
  }
}
