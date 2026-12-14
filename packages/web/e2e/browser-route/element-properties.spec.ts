// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { EN_GB_CATALOGUE } from "@mapcairn/core";
import { expect, type Page, test } from "@playwright/test";
import { mockThirdPartyServices } from "../support/network";

/*
 * The element's reflected properties and its `mapcairn-ready` event, on the
 * page that loads the browser bundle. A property writes its attribute, so what
 * a framework sets as a property draws the same map as markup, and the event
 * says the map is interactive.
 */

/** What the page puts on `window` for these checks. */
interface ReadyWindow extends Window {
  readyCount: number;
  sampleServices: object;
}

/** Opens the element page, which has defined the element and built the sample providers. */
async function openPage(page: Page): Promise<void> {
  await mockThirdPartyServices(page);
  await page.goto("/element.html");
  await page.waitForFunction(
    () =>
      (window as unknown as Partial<ReadyWindow>).sampleServices !==
        undefined && customElements.get("mapcairn-map") !== undefined,
  );
}

/** Adds an element, sets the properties on it before it is connected, and counts its ready events. */
async function addWithProperties(page: Page): Promise<void> {
  await page.evaluate(() => {
    const win = window as unknown as ReadyWindow;
    win.readyCount = 0;
    document.addEventListener("mapcairn-ready", () => {
      win.readyCount += 1;
    });
    const element = document.createElement("mapcairn-map") as HTMLElement &
      Record<string, unknown>;
    element.tools = ["search", "settings"];
    element.theme = "dark";
    element.label = "Depots";
    element.services = win.sampleServices;
    document.getElementById("host")?.append(element);
  });
}

test.describe("the element's properties and ready event", () => {
  test("draws the tools a property named, and writes them to the attributes", async ({
    page,
  }) => {
    await openPage(page);
    await addWithProperties(page);
    const element = page.locator("mapcairn-map");
    await expect(element).toHaveAttribute("tools", "search settings");
    await expect(element).toHaveAttribute("theme", "dark");
    await expect(element).toHaveAttribute("label", "Depots");
    await expect(
      page.getByRole("combobox", {
        name: EN_GB_CATALOGUE["tools.search.places"],
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: EN_GB_CATALOGUE["chrome.bar.settings"],
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: EN_GB_CATALOGUE["chrome.bar.layers"] }),
    ).toHaveCount(0);
  });

  test("sends mapcairn-ready once, and again when a property draws the map again", async ({
    page,
  }) => {
    await openPage(page);
    await addWithProperties(page);
    const count = () =>
      page.evaluate(() => (window as unknown as ReadyWindow).readyCount);
    await expect.poll(count).toBe(1);
    await page.evaluate(() => {
      (
        document.querySelector("mapcairn-map") as HTMLElement &
          Record<string, unknown>
      ).label = "Deliveries";
    });
    await expect.poll(count).toBe(2);
  });

  test("changes the theme of the map that is showing, from the property", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openPage(page);
    await addWithProperties(page);
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as ReadyWindow).readyCount),
      )
      .toBe(1);
    // The device is light, so a dark map shows the property was read.
    await expect(page.locator("mapcairn-map")).toHaveAttribute(
      "data-theme",
      "dark",
    );
    await page.evaluate(() => {
      (
        document.querySelector("mapcairn-map") as HTMLElement &
          Record<string, unknown>
      ).theme = "light";
    });
    await expect(page.locator("mapcairn-map")).toHaveAttribute(
      "data-theme",
      "light",
    );
  });
});
