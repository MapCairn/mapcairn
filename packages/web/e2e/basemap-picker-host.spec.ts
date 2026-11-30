// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";

test.describe("the basemap picker", () => {
  test.use({ reducedMotion: "reduce" });

  test("is drawn by an element that adds no box, so its group is laid out as a child of the Basemap section", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openMapOptions();

    const host = mapPage.page.getByTestId("basemap-picker").locator("xpath=..");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-basemap-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    const section = await host.evaluate(
      (element) => element.parentElement?.dataset.testid,
    );
    expect(section).toBe("sheet-section-basemap");
  });
});
