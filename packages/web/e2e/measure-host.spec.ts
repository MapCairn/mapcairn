// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";

const START = "#map=12.00/51.50000/-0.12000";

test.describe("the measure toolbar", () => {
  test.use({ reducedMotion: "reduce" });

  test("is drawn by an element that adds no box, so its landmark is laid out as a child of the bottom-centre slot", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.startMeasuring();

    const landmark = mapPage.measureToolbar.locator("xpath=..");
    expect(await landmark.evaluate((element) => element.localName)).toBe(
      "section",
    );
    const host = landmark.locator("xpath=..");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-measure-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    await expect(host.locator("xpath=..")).toHaveAttribute(
      "data-chrome",
      "bottom-centre",
    );
  });
});
