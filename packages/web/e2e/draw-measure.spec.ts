// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { seedStoredSettings } from "./support/services";

const START = "#map=12.00/51.50000/-0.12000";

test.describe("measuring in Draw", () => {
  test.use({ reducedMotion: "reduce" });

  test("offers Line first, then Area, Circle and Point", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.startDrawing();

    await expect(mapPage.drawToolbar.getByRole("radio")).toHaveText([
      "Line",
      "Area",
      "Circle",
      "Point",
    ]);
  });

  test("measures a distance from points added at the map centre", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.startDrawing();
    await mapPage.drawToolbar.getByRole("radio", { name: "Line" }).click();
    await mapPage.drawAddPoint.click();
    await mapPage.focusMap();
    await page.keyboard.press("Shift+ArrowDown");
    await expect
      .poll(async () => (await mapPage.hashView())?.lat ?? 99)
      .toBeLessThan(51.5);
    await mapPage.drawAddPoint.click();

    await expect(mapPage.drawMeasure).toContainText(/[\d.,]+ (m|km)$/);
  });

  test("clicks on the map add corners, and Area measures an area", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.startDrawing();
    await mapPage.drawToolbar.getByRole("radio", { name: "Area" }).click();

    const box = await mapPage.host.boundingBox();
    if (!box) {
      throw new Error("The map has no box.");
    }
    for (const [x, y] of [
      [box.width / 2 - 80, box.height / 2 - 80],
      [box.width / 2 + 80, box.height / 2 - 80],
      [box.width / 2, box.height / 2 + 40],
    ] as const) {
      await mapPage.host.click({ position: { x, y } });
    }

    await expect(mapPage.drawMeasure).toContainText(/(m²|km²|ha)/);
    await expect(mapPage.pinMarker).toHaveCount(0);
  });

  test("uses imperial units when they are chosen", async ({
    page,
    mapPage,
  }) => {
    await seedStoredSettings(page, { units: "imperial" });
    await mapPage.goto(START);
    await mapPage.startDrawing();
    await mapPage.drawToolbar.getByRole("radio", { name: "Line" }).click();
    await mapPage.drawAddPoint.click();
    await mapPage.focusMap();
    await page.keyboard.press("Shift+ArrowDown");
    await mapPage.drawAddPoint.click();

    await expect(mapPage.drawMeasure).toContainText(/(ft|mi)$/);
  });

  test.describe("in Afrikaans", () => {
    test.use({ language: "af" });

    test("writes imperial symbols the Afrikaans way, in the readout and on the scale bar", async ({
      page,
      mapPage,
    }) => {
      await seedStoredSettings(page, { units: "imperial" });
      await mapPage.goto("#map=10.00/51.50000/-0.12000");
      await expect(mapPage.scaleBar).toHaveText(/^[\d.,\s]+ myl$/);
      await mapPage.startDrawing();
      await mapPage.drawToolbar.getByRole("radio", { name: "Lyn" }).click();
      await mapPage.drawAddPoint.click();
      await mapPage.focusMap();
      await page.keyboard.press("Shift+ArrowDown");
      await mapPage.drawAddPoint.click();

      await expect(mapPage.drawMeasure).toContainText(/[\d.,\s]+ (ft|myl)$/);
    });
  });
});
