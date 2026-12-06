// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";

const START = "#map=15.00/48.85660/2.35220";

test.describe("focus on a phone, where the bar gives its place to a sheet or the drawing toolbar", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });

  test("returns to the Layers button when its sheet closes, as the bar shows again", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.openMapOptions();

    await mapPage.sheetClose.click();

    await expect(mapPage.sheet).toHaveAttribute("data-state", "closed");
    await expect(mapPage.mapOptionsButton).toBeVisible();
    await expect(mapPage.mapOptionsButton).toBeFocused();
  });

  test("goes to the chosen shape when Draw is pressed, and back to the Draw button after Done", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);

    await mapPage.drawButton.click();

    await expect(mapPage.drawToolbar).toBeVisible();
    await expect(
      mapPage.drawToolbar.getByRole("radio", { checked: true }),
    ).toBeFocused();

    await mapPage.drawPrimary.click();

    await expect(mapPage.drawToolbar).toHaveCount(0);
    await expect(mapPage.drawButton).toBeVisible();
    await expect(mapPage.drawButton).toBeFocused();
  });
});
