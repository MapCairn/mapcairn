// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { tabKey } from "./support/keys";

/** Paris, at a zoom where a few hundred pixels is a few hundred metres. */
const START = "#map=15.00/48.85660/2.35220";

test.use({ reducedMotion: "reduce", fastCredits: true });

/** The most Tab presses it takes to get from one control to another in the toolbar. */
const MOST_TABS = 12;

/** Presses `key` (from `tabKey`, so it reaches buttons in WebKit on macOS) until `target` has focus, so the route is one a keyboard can take. */
async function tabTo(
  page: Page,
  target: ReturnType<MapPage["page"]["locator"]>,
  key: string,
): Promise<void> {
  for (let presses = 0; presses < MOST_TABS; presses += 1) {
    if (await target.evaluate((node) => node === document.activeElement)) {
      return;
    }
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
}

/** The arrow key that moves to the next shape type: the type row follows the reading direction, so it is Left when the page is mirrored. */
function towardsNextType(direction: "ltr" | "rtl"): "ArrowLeft" | "ArrowRight" {
  return direction === "rtl" ? "ArrowLeft" : "ArrowRight";
}

/** Opens Draw with the Draw button from the keyboard, and checks focus lands on the chosen shape type. */
async function openDrawWithKeyboard(
  page: Page,
  mapPage: MapPage,
): Promise<void> {
  await mapPage.drawButton.focus();
  await page.keyboard.press("Enter");
  await expect(mapPage.drawToolbar).toBeVisible();
  await expect(
    mapPage.drawToolbar.getByRole("radio", { name: "Line" }),
  ).toBeFocused();
}

test.describe("drawing with the keyboard alone", () => {
  test("places the points of a line with the Add point button and finishes it with Finish", async ({
    page,
    mapPage,
    browserName,
  }) => {
    await mapPage.goto(START);
    await openDrawWithKeyboard(page, mapPage);

    await tabTo(page, mapPage.drawAddPoint, tabKey(browserName));
    await page.keyboard.press("Space");
    await expect(mapPage.drawStatus).toHaveText("Line 1, 1 point");
    await tabTo(page, mapPage.region, tabKey(browserName, true));
    await page.keyboard.press("ArrowRight");
    await tabTo(page, mapPage.drawAddPoint, tabKey(browserName));
    await page.keyboard.press("Space");
    await expect(mapPage.drawStatus).toHaveText("Line 1, 2 points");

    await tabTo(page, mapPage.drawPrimary, tabKey(browserName));
    await expect(mapPage.drawPrimary).toHaveText("Finish");
    await page.keyboard.press("Enter");
    await expect(mapPage.drawStatus).toHaveText("Line 1");
    // A line whose points stacked would measure "0 m".
    await expect(mapPage.drawMeasure).toContainText(/[1-9].* m$/);
    await expect(mapPage.drawPrimary).toHaveText("Done");
    await expect
      .poll(() => mapPage.announcements())
      .toContainEqual(expect.stringMatching(/^Line 1 finished\. Length /));
  });

  test("places the corners of an area with Space on the map and finishes it with Enter", async ({
    page,
    mapPage,
    direction,
  }) => {
    await mapPage.goto(START);
    await openDrawWithKeyboard(page, mapPage);

    await page.keyboard.press(towardsNextType(direction));
    await page.keyboard.press("Space");
    await expect(
      mapPage.drawToolbar.getByRole("radio", { name: "Area" }),
    ).toBeChecked();

    await mapPage.focusMap();
    await page.keyboard.press("Space");
    await expect(mapPage.drawStatus).toHaveText("Area 1, 1 point");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
    await expect(mapPage.drawStatus).toHaveText("Area 1, 3 points");
    await page.keyboard.press("Enter");
    await expect(mapPage.drawStatus).toHaveText("Area 1");
    await expect(mapPage.drawMeasure).toContainText(/[1-9].*(ha|m²)/);
    await expect(mapPage.drawPrimary).toHaveText("Done");
  });

  test("shows the instruction that applies: add points, none beside a finished shape's controls, then how to start the next", async ({
    page,
    mapPage,
  }) => {
    const hint = mapPage.drawToolbar.getByText(/Tap the map to add points/);
    await mapPage.goto(START);
    await openDrawWithKeyboard(page, mapPage);
    await expect(hint).toBeVisible();

    await mapPage.focusMap();
    await page.keyboard.press("Space");
    await expect(mapPage.drawStatus).toHaveText("Line 1, 1 point");
    await expect(hint).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
    await expect(mapPage.drawStatus).toHaveText("Line 1, 2 points");

    await page.keyboard.press("Enter");
    await expect(mapPage.drawStatus).toHaveText("Line 1");
    await expect(mapPage.drawSelectedGroup).toBeVisible();
    await expect(hint).toHaveCount(0);

    // Nothing is selected now, and the next tap or Space starts another line.
    await page.keyboard.press("Escape");
    await expect(mapPage.drawSelectedGroup).toHaveCount(0);
    await expect(hint).toBeVisible();
  });

  test("says how to move a point once one is placed", async ({
    page,
    mapPage,
    direction,
  }) => {
    await mapPage.goto(START);
    await openDrawWithKeyboard(page, mapPage);
    for (const kind of ["Area", "Circle", "Point"]) {
      await page.keyboard.press(towardsNextType(direction));
      await expect(
        mapPage.drawToolbar.getByRole("radio", { name: kind }),
      ).toBeFocused();
    }
    await page.keyboard.press("Space");
    await mapPage.focusMap();
    await page.keyboard.press("Space");
    await expect(mapPage.drawStatus).toHaveText("Point 1");
    await expect(
      mapPage.drawToolbar.getByText(/Drag a point, or use the arrow keys/),
    ).toBeVisible();
    await expect(
      mapPage.drawToolbar.getByText(/Tap the map to place a point/),
    ).toHaveCount(0);
  });
});
