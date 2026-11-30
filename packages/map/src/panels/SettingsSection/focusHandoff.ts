// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * Hands focus on when the thing that had it goes. It acts only if that thing
 * had focus when it went and focus has been left with nothing, so someone who
 * moved on is left alone. The Language status uses it: when the language loads,
 * the status and its Try again button go, and focus moves to the selected
 * language.
 */
export class FocusHandoff {
  readonly #onGone: () => void;
  readonly #activeElement: () => Element | null;
  #wasShown = false;
  #hadFocus = false;

  /**
   * @param onGone Called when focus is to be handed on.
   * @param activeElement Where focus is now. Defaults to the page's.
   */
  constructor(
    onGone: () => void,
    activeElement: () => Element | null = () => document.activeElement,
  ) {
    this.#onGone = onGone;
    this.#activeElement = activeElement;
  }

  /** The thing took focus. */
  gainedFocus(): void {
    this.#hadFocus = true;
  }

  /**
   * The thing lost focus. A person moving on ends the claim. A blur that comes
   * because the thing is being taken off the page (a browser sends it as the
   * thing is removed, while it is still on the page) is the focused thing
   * leaving, which the handoff follows.
   *
   * @param removed Whether the thing lost focus because it was being removed.
   */
  lostFocus(removed: boolean): void {
    if (!removed) {
      this.#hadFocus = false;
    }
  }

  /** Tells it whether the thing is shown, after each draw. */
  update(shown: boolean): void {
    const gone = this.#wasShown && !shown;
    this.#wasShown = shown;
    if (!gone) {
      return;
    }
    const mine = this.#hadFocus;
    this.#hadFocus = false;
    const focused = this.#activeElement();
    if (mine && (focused === null || focused === document.body)) {
      this.#onGone();
    }
  }
}
