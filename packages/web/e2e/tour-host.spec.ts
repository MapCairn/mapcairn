// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";

test.describe("the tour card", () => {
  test.use({ firstVisit: true, reducedMotion: "reduce" });

  test("is drawn by an element that adds no box, so its region is laid out as a child of the tour slot", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto();

    const region = page.getByTestId("tour-card");
    await expect(region).toBeVisible();
    expect(await region.evaluate((element) => element.localName)).toBe(
      "section",
    );
    const host = region.locator("xpath=..");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-tour-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    await expect(host.locator("xpath=..")).toHaveAttribute(
      "data-chrome",
      "tour",
    );
  });
});
