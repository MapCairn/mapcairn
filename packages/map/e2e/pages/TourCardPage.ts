// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, type Locator, type Page } from "@playwright/test";

/** The path of the fixture's second page, which `fixture:start` serves from its root. */
const TOUR_CARD_PATH = "/tour-card.html";

/**
 * The fixture's tour card layout state: a whole map over fake services, on a
 * first visit, given a tour. Located by role and accessible name, and by
 * `data-testid` and `data-chrome` for the card and the chrome's slots.
 */
export class TourCardPage {
  readonly page: Page;
  readonly card: Locator;
  /** The chrome's slot the card is drawn in. */
  readonly slot: Locator;
  readonly credits: Locator;

  constructor(page: Page) {
    this.page = page;
    this.card = page.getByTestId("tour-card");
    this.slot = page.locator('[data-chrome="tour"]');
    this.credits = page.locator('[data-chrome="attribution"]');
  }

  /** Loads the page and waits for the welcome card. */
  async goto(): Promise<void> {
    const response = await this.page.goto(TOUR_CARD_PATH);
    expect(response?.status()).toBe(200);
    await expect(this.card).toBeVisible();
  }
}
