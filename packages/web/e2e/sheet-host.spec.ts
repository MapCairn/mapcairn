// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";

const START = "#map=12.00/51.50000/-0.12000";

test.describe("the sheet", () => {
  test.use({ reducedMotion: "reduce" });

  test("is drawn by an element that adds no box, so its surface is laid out as a child of the chrome", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.openMapOptions();

    await expect(mapPage.sheet).toBeVisible();
    const host = mapPage.sheet.locator("xpath=..");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-sheet-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    await expect(host.locator("xpath=..")).toHaveAttribute(
      "data-chrome-root",
      "",
    );
  });

  test("holds the content, which is drawn by an element of its own, in the one scrolling box", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.openMapOptions();

    const content = page.getByTestId("sheet-content");
    await expect(content).toBeVisible();
    const host = content.locator("xpath=..");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-sheet-content-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    await expect(host.locator("xpath=..")).toHaveCSS("overflow-y", "auto");
  });
});
