// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { axeViolations } from "./support/a11y";
import { tabKey } from "./support/keys";
import { mockLayerProviders } from "./support/layers";
import { scriptSelection, selectedRefs } from "./support/services";
import { collapseCredits, waitForStableLayout } from "./support/states";

const QUAKE = { layerId: "earthquakes", featureId: "tx2026wbxhyh" };
const OTHER_QUAKE = { layerId: "earthquakes", featureId: "other" };
/** The map is centered on the quake, so the I key finds it. */
const QUAKE_VIEW = "#layers=earthquakes&map=6.00/31.65000/-104.41500";
/**
 * The most Tab presses from the card's title to its Select toggle. Before it
 * come the sheet's Close and Back buttons, the card's link and Show on map,
 * which is four stops, so 12 leaves room for a card with a few more links; a
 * toggle the loop does not reach in 12 is out of the tab order, and the test
 * fails.
 */
const TABS_TO_TOGGLE = 12;

/**
 * The Select toggle on the open feature card: the one way the SDK lets a
 * person select, which the site shows here only because the seam supplies the
 * store the site builds none of.
 */
test.describe("the Select toggle on the feature card", () => {
  test.use({ reducedMotion: "reduce" });

  test("is reached from the I key by Tab, pressed with Space and Enter, and announced", async ({
    browserName,
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await scriptSelection(page);
    await mapPage.goto(QUAKE_VIEW);
    await mapPage.focusMap();
    await openCardWithI(page);
    await expect(page.getByTestId("sheet-title")).toBeFocused();

    const toggle = page.getByTestId("feature-card-select");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    for (
      let presses = 0;
      presses < TABS_TO_TOGGLE && !(await toggle.evaluate(isFocused));
      presses += 1
    ) {
      await page.keyboard.press(tabKey(browserName));
    }
    await expect(toggle).toBeFocused();

    await page.keyboard.press("Space");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(toggle).toBeFocused();
    await expect(mapPage.politeAnnouncer).toContainText("1 selected.");
    expect(await selectedRefs(page)).toEqual([QUAKE]);
    await expect(page.getByTestId("selection-highlight")).toHaveCount(1);

    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(mapPage.politeAnnouncer).toContainText("0 selected.");
    expect(await selectedRefs(page)).toEqual([]);
  });

  test("is on the card a layer's list opens, and follows a change the page makes", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await scriptSelection(page);
    await mapPage.goto("#layers=earthquakes");
    await mapPage.openMapOptions();
    await mapPage.openLayerDetails("earthquakes");
    const list = page.getByTestId("layer-list-earthquakes");
    await list.locator("summary").click();
    await list.getByTestId("layer-list-row").first().click();

    const toggle = page.getByTestId("feature-card-select");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await page.evaluate(() => {
      window.__mapcairnSelection?.store.clear();
    });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
  });

  test("refuses a feature past the limit, says so and stays not pressed", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await scriptSelection(page, { limit: 1, refs: [OTHER_QUAKE] });
    await mapPage.goto(QUAKE_VIEW);
    await mapPage.focusMap();
    await openCardWithI(page);
    const toggle = page.getByTestId("feature-card-select");

    await toggle.click();

    await expect(mapPage.assertiveAnnouncer).toContainText(
      "The selection holds 1 at most. Nothing was added.",
    );
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(await selectedRefs(page)).toEqual([OTHER_QUAKE]);
  });

  test("is left out when the page gives no store", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await mapPage.goto(QUAKE_VIEW);
    await mapPage.focusMap();
    await openCardWithI(page);

    await expect(page.getByTestId("feature-card")).toBeVisible();
    await expect(page.getByTestId("feature-card-select")).toHaveCount(0);
  });
});

/**
 * Presses the I key on the focused map until the card opens. The quake feed
 * loads after the page does, so a press before it has loaded finds nothing,
 * and on a slow machine that is the first press.
 */
async function openCardWithI(page: Page): Promise<void> {
  await expect(async () => {
    await page.keyboard.press("i");
    await expect(page.getByTestId("sheet-title")).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 20_000 });
}

/** Whether the element has focus, for a loop that presses Tab until it does. */
function isFocused(element: Element): boolean {
  return element.ownerDocument.activeElement === element;
}

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
] as const;

test.describe("the Select toggle on the feature card @a11y", () => {
  test.use({ reducedMotion: "reduce", fastCredits: true });
  test.setTimeout(90_000);

  for (const viewport of VIEWPORTS) {
    for (const colorScheme of ["light", "dark"] as const) {
      for (const selected of [false, true]) {
        test(`passes axe in ${colorScheme} at ${viewport.width}px, ${selected ? "selected" : "not selected"} @a11y`, async ({
          page,
          mapPage,
        }) => {
          await mockLayerProviders(page);
          await scriptSelection(page, { refs: selected ? [QUAKE] : [] });
          await page.setViewportSize(viewport);
          await page.emulateMedia({ colorScheme });
          await mapPage.goto(QUAKE_VIEW);
          await collapseCredits(mapPage);
          await mapPage.focusMap();
          await openCardWithI(page);
          await expect(page.getByTestId("feature-card-select")).toHaveAttribute(
            "aria-pressed",
            String(selected),
          );
          await waitForStableLayout(page);

          expect(await axeViolations(page)).toEqual([]);
        });
      }
    }
  }
});
