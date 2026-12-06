// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { STREETS_TILE_PATTERN } from "./support/network";
import { viewportDetails } from "./support/states";

/*
 * The top of the Layers sheet: a Map style row, collapsed, that names the
 * basemap and opens to the basemap tiles, and under it, always in view, the
 * Flat and Globe switch.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

/** The most the row's top may be below the sheet's title, in CSS pixels: one short row, not a long scroll. */
const MAX_DISTANCE_FROM_TITLE_PX = 120;

const PHONE = { width: 390, height: 844 } as const;
const SMALL_PHONE = { width: 320, height: 568 } as const;

test.describe("the Map style row", () => {
  test(
    "is the first thing in the Layers sheet, collapsed, and names the basemap, with the Map shape switch in view under it",
    viewportDetails(PHONE),
    async ({ page, mapPage }) => {
      await page.setViewportSize(PHONE);
      await mapPage.goto();
      await mapPage.openLayers();

      await expect(mapPage.mapStyleToggle).toBeVisible();
      await expect(mapPage.mapStyleToggle).toContainText("Map style");
      await expect(mapPage.mapStyleToggle).toContainText("Bright");
      await expect(mapPage.mapStyleToggle).not.toContainText("Flat");
      await expect(mapPage.basemapPicker).toBeHidden();
      await expect(mapPage.mapShape).toBeInViewport({ ratio: 1 });

      const [title, row, shape] = await Promise.all([
        mapPage.sheetHeading.boundingBox(),
        mapPage.mapStyleToggle.boundingBox(),
        mapPage.mapShape.boundingBox(),
      ]);
      if (!(title && row && shape)) {
        throw new Error(
          "The title, the Map style row or Map shape has no box.",
        );
      }
      expect(row.y - (title.y + title.height)).toBeLessThan(
        MAX_DISTANCE_FROM_TITLE_PX,
      );
      expect(shape.y, "Map shape is under the Map style row").toBeGreaterThan(
        row.y + row.height,
      );
    },
  );

  test("opens by pointer or keyboard to the basemaps, and Map shape needs no opening", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openLayers();

    await mapPage.mapShape.getByRole("radio", { name: "Globe" }).click();
    await expect
      .poll(() => mapPage.announcements())
      .toContain("Map shape: globe");
    await expect(mapPage.basemapPicker).toBeHidden();

    await mapPage.mapStyleToggle.focus();
    await page.keyboard.press("Enter");
    await expect(mapPage.basemapPicker).toBeVisible();
    await expect(mapPage.mapShape).toBeVisible();
  });

  test("follows a basemap choice in its summary and stays open", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openMapOptions();
    await mapPage.chooseBasemap("Liberty");

    await expect(mapPage.mapStyleToggle).toContainText("Liberty");
    await expect(mapPage.basemapPicker).toBeVisible();
  });

  test("stays closed when the sheet draws again, and stays open when a person left it open", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openLayers();

    // A choice made in the sheet draws it again; a closed row is not reopened.
    await mapPage.mapShape.getByRole("radio", { name: "Globe" }).click();
    await expect(
      mapPage.mapShape.getByRole("radio", { name: "Globe" }),
    ).toBeChecked();
    await expect(mapPage.basemapPicker).toBeHidden();

    await mapPage.mapStyleToggle.click();
    await expect(mapPage.basemapPicker).toBeVisible();
    await mapPage.mapShape.getByRole("radio", { name: "Flat" }).click();
    await expect(
      mapPage.mapShape.getByRole("radio", { name: "Flat" }),
    ).toBeChecked();
    await expect(mapPage.basemapPicker).toBeVisible();

    await mapPage.mapStyleToggle.click();
    await expect(mapPage.basemapPicker).toBeHidden();
    await mapPage.mapShape.getByRole("radio", { name: "Globe" }).click();
    await expect(
      mapPage.mapShape.getByRole("radio", { name: "Globe" }),
    ).toBeChecked();
    await expect(mapPage.basemapPicker).toBeHidden();
  });

  test(
    "keeps the row and Map shape in view from the top of the sheet at 320x568, as the shape changes",
    viewportDetails(SMALL_PHONE),
    async ({ page, mapPage }) => {
      await page.setViewportSize(SMALL_PHONE);
      await mapPage.goto();
      await mapPage.openLayers();
      await mapPage.mapShape.getByRole("radio", { name: "Globe" }).click();

      await expect(mapPage.mapStyleToggle).toBeInViewport({ ratio: 1 });
      await expect(mapPage.mapShape).toBeInViewport({ ratio: 1 });
      await expect(mapPage.basemapPicker).toBeHidden();
    },
  );

  test("keeps a basemap's note and Try again in view when the row is closed", async ({
    page,
    mapPage,
  }) => {
    await page.route(STREETS_TILE_PATTERN, (route) => route.abort("failed"));
    await mapPage.goto("#map=8.00/-33.90000/18.40000/30");
    await mapPage.openMapOptions();
    await mapPage.pressBasemapTile("Streets");
    await mapPage.sheetClose.click();
    await expect(page.getByTestId("basemap-error")).toContainText(
      "Streets is not available right now.",
      { timeout: 20_000 },
    );

    await mapPage.openLayers();
    await expect(mapPage.basemapPicker).toBeHidden();
    const again = page.getByRole("button", { name: "Try again" });
    await expect(again).toBeInViewport();
    await expect(
      page
        .getByTestId("sheet-section-basemap")
        .locator("p", { hasText: "Not available right now" }),
    ).toBeVisible();

    await again.click();
    await expect(again).toHaveCount(0);
    await expect(mapPage.mapStyleToggle).toBeFocused();
    await expect(mapPage.basemapPicker).toBeHidden();
  });

  test.describe("in Afrikaans", () => {
    test.use({ language: "af" });

    test("is named in Afrikaans, with the basemap in the summary and the shape switch under it", async ({
      page,
      mapPage,
    }) => {
      await mapPage.goto();
      await mapPage.openLayers();
      await expect(mapPage.mapStyleToggle).toContainText("Kaartstyl");
      await expect(mapPage.mapStyleToggle).toContainText("Bright");
      await expect(
        page
          .getByRole("radiogroup", { name: "Kaartvorm" })
          .getByRole("radio", { name: "Plat" }),
      ).toBeVisible();
    });
  });
});
