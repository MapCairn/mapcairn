// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";

test.describe("the basemap picker", () => {
  test.use({ reducedMotion: "reduce" });

  test("is drawn by an element that adds no box, so its Map style section is laid out as a child of the sheet's content", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openMapOptions();

    const host = mapPage.page
      .getByTestId("sheet-section-basemap")
      .locator("xpath=..");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-basemap-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    const parent = await host.evaluate(
      (element) => element.parentElement?.dataset.testid,
    );
    expect(parent).toBe("sheet-content");
  });
});
