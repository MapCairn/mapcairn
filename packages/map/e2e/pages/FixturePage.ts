// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, type Locator, type Page } from "@playwright/test";

/** The path of the component-states fixture, which `fixture:start` serves from its root. */
const FIXTURE_PATH = "/";

/**
 * The component-states fixture: one page that shows every primitive of the map
 * interface in every state. Located by role and accessible name, and by
 * `data-testid` for each component's demo.
 */
export class FixturePage {
  readonly page: Page;
  readonly heading: Locator;
  readonly skipLink: Locator;
  readonly main: Locator;
  /** The demo of the segmented control, which draws after its element has loaded. */
  readonly unitsControl: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole("heading", { level: 1 });
    this.skipLink = page.getByRole("link", { name: "Skip to content" });
    this.main = page.getByTestId("component-states");
    this.unitsControl = page.getByRole("radiogroup", {
      name: "Units",
      exact: true,
    });
  }

  /** Loads the page and waits until the lazily defined segmented control has drawn. */
  async goto(): Promise<void> {
    const response = await this.page.goto(FIXTURE_PATH);
    expect(response?.status()).toBe(200);
    await expect(this.unitsControl).toBeVisible();
  }

  /** One component's demo, by the name of its heading. */
  demo(name: string): Locator {
    return this.page.getByTestId(`demo-${name}`);
  }
}
