// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { viewportDetails } from "./support/states";

/*
 * The Map style row: one short line at the top of the Layers sheet, collapsed,
 * that names the basemap and the map shape and opens to the basemaps and the
 * Flat and Globe switch.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

/** The most the row's top may be below the sheet's title, in CSS pixels: one short row, not a long scroll. */
const MAX_DISTANCE_FROM_TITLE_PX = 120;

const PHONE = { width: 390, height: 844 } as const;
const SMALL_PHONE = { width: 320, height: 568 } as const;

test.describe("the Map style row", () => {
  test(
    "is the first thing in the Layers sheet, collapsed, and names the basemap and the shape",
    viewportDetails(PHONE),
    async ({ page, mapPage }) => {
      await page.setViewportSize(PHONE);
      await mapPage.goto();
      await mapPage.openLayers();

      await expect(mapPage.mapStyleToggle).toBeVisible();
      await expect(mapPage.mapStyleToggle).toContainText("Map style");
      await expect(mapPage.mapStyleToggle).toContainText("Bright, Flat");
      await expect(mapPage.basemapPicker).toBeHidden();

      const [title, row] = await Promise.all([
        mapPage.sheetHeading.boundingBox(),
        mapPage.mapStyleToggle.boundingBox(),
      ]);
      if (!(title && row)) {
        throw new Error("The sheet title or the Map style row has no box.");
      }
      expect(row.y - (title.y + title.height)).toBeLessThan(
        MAX_DISTANCE_FROM_TITLE_PX,
      );
    },
  );

  test("opens by pointer or keyboard to the basemaps and the Map shape switch, and says the shape in its summary", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openLayers();

    await mapPage.mapStyleToggle.focus();
    await page.keyboard.press("Enter");
    await expect(mapPage.basemapPicker).toBeVisible();
    const shape = page.getByRole("radiogroup", { name: "Map shape" });
    await expect(shape).toBeVisible();

    await shape.getByRole("radio", { name: "Globe" }).click();
    await expect(mapPage.mapStyleToggle).toContainText("Bright, Globe");
    await expect(mapPage.basemapPicker).toBeVisible();
    await expect
      .poll(() => mapPage.announcements())
      .toContain("Map shape: globe");

    await page.keyboard.press("Escape");
    await mapPage.openLayers();
    await expect(mapPage.mapStyleToggle).toContainText("Bright, Globe");
    await expect(mapPage.basemapPicker).toBeHidden();
  });

  test("follows a basemap choice in its summary, and keeps its place while the sheet redraws", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openMapOptions();
    await mapPage.chooseBasemap("Liberty");

    await expect(mapPage.mapStyleToggle).toContainText("Liberty, Flat");
    await expect(mapPage.basemapPicker).toBeVisible();
  });

  test(
    "finds Globe on the page from the summary once the map is a globe, at 320x568",
    viewportDetails(SMALL_PHONE),
    async ({ page, mapPage }) => {
      await page.setViewportSize(SMALL_PHONE);
      await mapPage.goto();
      await mapPage.openMapOptions();
      await page
        .getByRole("radiogroup", { name: "Map shape" })
        .getByRole("radio", { name: "Globe" })
        .click();
      await mapPage.mapStyleToggle.click();
      await expect(mapPage.basemapPicker).toBeHidden();
      await expect(mapPage.mapStyleToggle).toBeInViewport({ ratio: 1 });
      await expect(mapPage.mapStyleToggle).toContainText("Globe");
    },
  );

  test.describe("in Afrikaans", () => {
    test.use({ language: "af" });

    test("is named in Afrikaans, with the shape's word in the summary", async ({
      mapPage,
    }) => {
      await mapPage.goto();
      await mapPage.openLayers();
      await expect(mapPage.mapStyleToggle).toContainText("Kaartstyl");
      await expect(mapPage.mapStyleToggle).toContainText("Plat");
    });
  });
});
