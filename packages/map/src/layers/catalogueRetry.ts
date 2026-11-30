// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** What {@link CatalogueRetry.observe} says about a look at the catalogue. */
export interface RetryLook {
  /** Whether a retry that Try again started is under way, as of this look. */
  readonly retrying: boolean;
  /** Whether it is retrying and the catalogue is loading: the words say so and the button is busy. */
  readonly now: boolean;
}

/**
 * Whether a retry that Try again started is under way. It starts at the press
 * and ends once the catalogue has been seen loading and has stopped, so a
 * catalogue that publishes `loading` only after `refresh()` has returned is
 * still taken as one retry. The look that sees it stop still says it was
 * retrying, which is how a part knows the button went because the retry
 * recovered, even if a browser gave the press no focus.
 */
export class CatalogueRetry {
  #retrying = false;
  #sawLoading = false;

  /** Try again was pressed. */
  start(): void {
    this.#sawLoading = false;
    this.#retrying = true;
  }

  /**
   * Looks at the catalogue after a draw.
   *
   * @param loading Whether the catalogue, or a refresh of it, is loading.
   */
  observe(loading: boolean): RetryLook {
    const retrying = this.#retrying;
    if (retrying && loading) {
      this.#sawLoading = true;
    }
    if (retrying && !loading && this.#sawLoading) {
      this.#sawLoading = false;
      this.#retrying = false;
    }
    return { retrying, now: retrying && loading };
  }
}
