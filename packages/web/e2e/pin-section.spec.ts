// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";

test.describe("the Pin section", () => {
  test.use({ reducedMotion: "reduce" });

  test("is drawn by an element that adds no box, so the card replaces the panel's content", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openMapOptions();
    await mapPage.dropPinButton.click();

    const card = mapPage.page.getByTestId("pin-card");
    const host = card.locator("xpath=..");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-pin-card-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    const parent = await host.evaluate(
      (element) => element.parentElement?.dataset.testid,
    );
    expect(parent).toBe("sheet-takeover");
    await expect(card).toBeVisible();
    await expect(mapPage.page.getByTestId("sheet-title")).toHaveText(
      "Dropped pin",
    );
  });
});
