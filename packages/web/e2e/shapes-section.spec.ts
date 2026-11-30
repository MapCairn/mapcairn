// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";

test.describe("the Shapes section", () => {
  test.use({ reducedMotion: "reduce" });

  test("is drawn by an element that adds no box, so it is laid out as a section of the sheet", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.startDrawing();
    await mapPage.drawShapesButton.click();

    const host = mapPage.shapesSection.locator("xpath=..");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-shapes-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    const parent = await host.evaluate(
      (element) => element.parentElement?.dataset.testid,
    );
    expect(parent).toBe("sheet-content");
    await expect(
      mapPage.shapesSection.getByTestId("shapes-empty"),
    ).toBeVisible();
  });
});
