// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { mockLayerProviders } from "./support/layers";
import { collapseCredits } from "./support/states";

/** Three layers on, bottom first: the list shows them top first. */
const THREE = "#layers=imagery,earthquakes,world-countries";
const TOP = "Countries by population";
const MIDDLE = "Earthquakes";
const BOTTOM = "Satellite imagery";

test.describe("the order on the map list", () => {
  test.use({ reducedMotion: "reduce", fastCredits: true });

  test.beforeEach(async ({ page }) => {
    await mockLayerProviders(page);
  });

  test("lists the layers that are on, top first, and the key follows", async ({
    mapPage,
  }) => {
    await mapPage.goto(THREE);
    await mapPage.openLayers();

    await expect(mapPage.layerOrder.getByRole("listitem")).toHaveText([
      TOP,
      MIDDLE,
      BOTTOM,
    ]);
    await expect(
      mapPage.layersSection.getByRole("heading", {
        name: "Order on the map",
      }),
    ).toBeVisible();
  });

  test("moves a layer with the keyboard, keeps focus on the button, updates the link and the key, and says it once", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(THREE);
    await mapPage.openLayers();
    const up = mapPage.layerOrder.getByRole("button", {
      name: `Move ${BOTTOM} up`,
    });
    await up.focus();

    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/layers=earthquakes,imagery,world-countries/);
    await expect(mapPage.layerOrder.getByRole("listitem")).toHaveText([
      TOP,
      BOTTOM,
      MIDDLE,
    ]);
    await expect(up).toBeFocused();
    await expect
      .poll(async () =>
        (await mapPage.announcements()).filter((said) =>
          said.includes("moved to"),
        ),
      )
      .toEqual(["Satellite imagery moved to 2 of 3."]);

    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/layers=earthquakes,world-countries,imagery/);
    await expect(up).toBeFocused();
    await expect(up).toHaveAttribute("aria-disabled", "true");
    await expect
      .poll(async () =>
        (await mapPage.announcements()).filter((said) =>
          said.includes("moved to"),
        ),
      )
      .toEqual([
        "Satellite imagery moved to 2 of 3.",
        "Satellite imagery moved to 1 of 3.",
      ]);
  });

  test("leaves a button at an end focusable, does nothing when pressed and says nothing", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(THREE);
    await mapPage.openLayers();
    const top = mapPage.layerOrder.getByRole("button", {
      name: `Move ${TOP} up`,
    });
    const bottom = mapPage.layerOrder.getByRole("button", {
      name: `Move ${BOTTOM} down`,
    });
    await expect(top).toHaveAttribute("aria-disabled", "true");
    await expect(bottom).toHaveAttribute("aria-disabled", "true");

    await top.focus();
    await page.keyboard.press("Enter");
    await bottom.focus();
    await page.keyboard.press("Space");

    await expect(bottom).toBeFocused();
    await expect(page).toHaveURL(/layers=imagery,earthquakes,world-countries/);
    expect(
      (await mapPage.announcements()).filter((said) =>
        said.includes("moved to"),
      ),
    ).toEqual([]);
  });

  test("moves a layer down to the bottom and keeps focus on its button as it becomes disabled", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(THREE);
    await mapPage.openLayers();
    const down = mapPage.layerOrder.getByRole("button", {
      name: `Move ${TOP} down`,
    });
    await down.focus();

    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");

    await expect(mapPage.layerOrder.getByRole("listitem")).toHaveText([
      MIDDLE,
      BOTTOM,
      TOP,
    ]);
    await expect(down).toBeFocused();
    await expect(down).toHaveAttribute("aria-disabled", "true");
    await expect(page).toHaveURL(/layers=world-countries,imagery,earthquakes/);
  });

  test("shows only while two or more layers are on", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto("#layers=earthquakes");
    await mapPage.openLayers();
    await expect(mapPage.layersSection).toBeVisible();
    await expect(mapPage.layerOrder).toHaveCount(0);

    await page.getByTestId("layer-imagery").getByRole("switch").first().click();

    await expect(mapPage.layerOrder.getByRole("listitem")).toHaveText([
      MIDDLE,
      BOTTOM,
    ]);
  });

  test("opens a link with a moved order fresh, listing it and the key in that order", async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mapPage.goto("#layers=world-countries,imagery,earthquakes");
    await collapseCredits(mapPage);
    await expect(mapPage.mapKey).toBeVisible();
    await expect
      .poll(() =>
        mapPage.mapKey.getByRole("heading", { level: 3 }).allTextContents(),
      )
      .toEqual([MIDDLE, TOP]);

    await mapPage.openLayers();

    await expect(mapPage.layerOrder.getByRole("listitem")).toHaveText([
      MIDDLE,
      BOTTOM,
      TOP,
    ]);
  });

  test("puts a layer back at the top of its kind when it is turned off and on, whatever place it had", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(THREE);
    await mapPage.openLayers();
    const order = mapPage.layerOrder.getByRole("listitem");
    await expect(order).toHaveText([TOP, MIDDLE, BOTTOM]);

    const countries = page
      .getByTestId("layer-world-countries")
      .getByRole("switch")
      .first();
    await countries.click();
    await expect(order).toHaveText([MIDDLE, BOTTOM]);
    await countries.click();

    // Polygons go above tiles and below points, not back to the top.
    await expect(order).toHaveText([MIDDLE, TOP, BOTTOM]);
  });

  test("follows the order in the map key, top layer first", async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mapPage.goto(THREE);
    await collapseCredits(mapPage);
    await expect(mapPage.mapKey).toBeVisible();
    const names = () =>
      mapPage.mapKey.getByRole("heading", { level: 3 }).allTextContents();
    await expect.poll(names).toEqual([TOP, MIDDLE]);

    await mapPage.openLayers();
    await mapPage.layerOrder
      .getByRole("button", { name: `Move ${TOP} down` })
      .click();
    await mapPage.sheetClose.click();

    await expect(mapPage.mapKey).toBeVisible();
    await expect.poll(names).toEqual([MIDDLE, TOP]);
  });
});
