// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { tabKey } from "./support/keys";
import { mockLayerProviders } from "./support/layers";

/** A permalink with two layers on, in different groups. */
const TWO_LAYERS = "#layers=earthquakes,imagery&earthquakes.window=week";

/** Well past the 10 seconds an Undo offer once lasted. */
const HALF_A_MINUTE_MS = 30_000;

test.describe("turning layers off at once", () => {
  test.use({ reducedMotion: "reduce" });

  test("the button is disabled, not hidden, while no layer is on", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await mapPage.goto();
    await mapPage.openMapOptions();
    await expect(mapPage.turnOffAllButton).toBeVisible();
    await expect(mapPage.turnOffAllButton).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await expect(mapPage.turnOffAllButton).toContainText("0 on");
    await expect(mapPage.turnOffAllButton).toHaveAccessibleDescription(
      mapPage.messages["layers.turnOff.none"],
    );
    await mapPage.turnOffAllButton.focus();
    await expect(mapPage.turnOffAllButton).toBeFocused();
  });

  test("turns every layer off in one step, says so once, and Undo brings them back with their controls", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await mapPage.goto(TWO_LAYERS);
    await mapPage.openMapOptions();
    const quakes = page.getByTestId("layer-earthquakes").getByRole("switch");
    await expect(quakes.first()).toBeChecked();
    await expect(mapPage.turnOffAllButton).toContainText("2 on");
    await expect(mapPage.turnOffAllButton).not.toHaveAttribute(
      "aria-describedby",
    );

    await mapPage.turnOffAllButton.click();

    await expect(mapPage.layersSection).toContainText("Turned off 2 layers.");
    await expect(mapPage.turnOffAllButton).toContainText("0 on");
    await expect(quakes.first()).not.toBeChecked();
    await expect(page).not.toHaveURL(/layers=/);
    await expect
      .poll(() => mapPage.announcements())
      .toContain("2 layers turned off. Undo available");

    await mapPage.undoTurnOffButton.click();

    await expect(quakes.first()).toBeChecked();
    await expect(page).toHaveURL(/layers=earthquakes,imagery/);
    await expect(page).toHaveURL(/earthquakes\.window=week/);
    await mapPage.openLayerDetails("earthquakes");
    await expect(
      page
        .getByTestId("layer-earthquakes")
        .getByRole("radio", { name: "Week" }),
    ).toBeChecked();
    await expect(mapPage.turnOffAllButton).toContainText("2 on");
    await expect
      .poll(() => mapPage.announcements())
      .toContain("2 layers turned back on");
  });

  test("says Undo worked even when the layers load straight after it", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await mapPage.goto(TWO_LAYERS);
    await mapPage.openMapOptions();
    await mapPage.turnOffAllButton.click();
    // No wait between the two clicks: Undo and the loads it starts fall inside
    // the announcer's window after the turning-off message.
    await mapPage.undoTurnOffButton.click();
    await expect
      .poll(() => mapPage.announcements())
      .toContain("2 layers turned back on");
  });

  test.describe("with no countdown on Undo", () => {
    test.use({ fastCredits: true });

    test("stays after a tap, however long it is left, until a layer is switched by hand", async ({
      page,
      mapPage,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "mobile-chromium",
        "A tap needs the touch project.",
      );
      await mockLayerProviders(page);
      await mapPage.goto(TWO_LAYERS);
      await mapPage.openMapOptions();

      await mapPage.turnOffAllButton.tap();
      await expect(mapPage.layersSection).toContainText("Turned off 2 layers.");
      await page.clock.fastForward(HALF_A_MINUTE_MS);

      await expect(mapPage.undoTurnOffButton).toBeVisible();

      await page
        .getByTestId("layer-earthquakes")
        .getByRole("switch")
        .first()
        .tap();
      await expect(mapPage.undoTurnOffButton).toHaveCount(0);
    });
  });

  test("works from the keyboard: Enter turns them off, Tab reaches Undo, Enter undoes", async ({
    browserName,
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await mapPage.goto(TWO_LAYERS);
    await mapPage.openMapOptions();
    await mapPage.turnOffAllButton.focus();
    await page.keyboard.press("Enter");
    await expect(mapPage.turnOffAllButton).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
    await expect(mapPage.undoTurnOffButton).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(mapPage.turnOffAllButton).toBeFocused();
    await expect(mapPage.turnOffAllButton).toContainText("2 on");
  });

  test("a group's action turns off only that group, and its Undo is beside it", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await mapPage.goto(TWO_LAYERS);
    await mapPage.openMapOptions();
    const group = mapPage.layersSection.getByRole("button", {
      name: "Turn off 1 in Earthquakes and volcanoes",
    });
    await group.click();
    await expect(mapPage.layersSection).toContainText(
      "Turned off 1 in Earthquakes and volcanoes.",
    );
    await expect(mapPage.undoTurnOffButton).toBeFocused();
    await expect(page).toHaveURL(/layers=imagery/);
    await expect(mapPage.turnOffAllButton).toContainText("1 on");
    await mapPage.undoTurnOffButton.click();
    await expect(page).toHaveURL(/layers=[^&]*earthquakes/);
  });
});
