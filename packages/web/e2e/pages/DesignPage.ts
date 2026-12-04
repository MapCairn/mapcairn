// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, type Locator, type Page } from "@playwright/test";

/**
 * The living style guide at `/design`, which exists only in development and
 * e2e builds. Located by role and accessible name, and by `data-testid` for
 * the font gate and the contrast table.
 */
export class DesignPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly skipLink: Locator;
  readonly main: Locator;
  readonly nav: Locator;
  /** The page theme control: a radio group named "Theme". */
  readonly themeControl: Locator;
  /** The element that carries `data-font-loaded`. */
  readonly fontGate: Locator;
  readonly contrastTable: Locator;
  /** The section that draws the map element. */
  readonly mapSection: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole("heading", { level: 1 });
    this.skipLink = page.getByRole("link", { name: "Skip to content" });
    this.main = page.getByTestId("design-guide");
    this.nav = page.getByRole("navigation", { name: "On this page" });
    this.themeControl = page.getByRole("radiogroup", { name: "Theme" });
    this.fontGate = page.getByTestId("font-gate");
    this.contrastTable = page.getByTestId("contrast-table");
    this.mapSection = page.getByRole("region", { name: "Map element" });
  }

  /**
   * Loads the page and waits until the page script has run (the theme
   * control is browser-only), the element has drawn its map and the font gate has a
   * result.
   */
  async goto(): Promise<void> {
    const response = await this.page.goto("/design");
    expect(response?.status()).toBe(200);
    await expect(this.themeControl).toBeVisible();
    await expect(this.mapSection.locator("[data-map-host]")).toBeAttached();
    await expect(this.fontGate).not.toHaveAttribute(
      "data-font-loaded",
      "pending",
    );
  }

  /** The scrolling container the whole page lives in (the document is fixed). */
  scroller(): Locator {
    return this.main.locator("xpath=..");
  }
}
