// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, type Locator, type Page } from "@playwright/test";

/** The path of the fixture's palette page, which `fixture:start` serves from its root. */
const PALETTE_PATH = "/palette.html";

/**
 * The fixture's command palette state: a whole map over fake services, a page
 * button that opens the palette, and five commands. Located by role and
 * accessible name, and by `data-testid` for the dialog.
 */
export class PalettePage {
  readonly page: Page;
  /** The page's own control that opens the palette, outside the map. */
  readonly opener: Locator;
  readonly dialog: Locator;
  readonly input: Locator;
  readonly options: Locator;
  readonly close: Locator;
  readonly map: Locator;
  /** The dialog's own polite live region. */
  readonly live: Locator;

  constructor(page: Page) {
    this.page = page;
    this.opener = page.getByRole("button", { name: "Commands" });
    this.dialog = page.getByTestId("palette");
    this.input = page.getByRole("combobox", {
      name: "Find a place or a command",
    });
    this.options = page.getByRole("option");
    this.close = this.dialog.getByRole("button", { name: "Close" });
    this.map = page.locator("mapcairn-map");
    this.live = this.dialog.getByTestId("live-region-polite");
  }

  /** Loads the page and waits for the map's interface. */
  async goto(rows = 0): Promise<void> {
    const response = await this.page.goto(`${PALETTE_PATH}?rows=${rows}`);
    expect(response?.status()).toBe(200);
    await expect(this.opener).toBeVisible();
    await expect(
      this.page.getByRole("button", { name: "Layers", exact: true }),
    ).toBeVisible();
  }

  /** Opens the palette from the page's own control and waits for its field. */
  async open(): Promise<void> {
    await this.opener.click();
    await expect(this.dialog).toBeVisible();
    await expect(this.input).toBeFocused();
  }
}
