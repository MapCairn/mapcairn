// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { mockLayerProviders } from "./support/layers";

/** A permalink with one layer on, which has a status, controls, a key and a list. */
const ONE_LAYER = "#layers=earthquakes&earthquakes.window=week";

test.describe("a layer in the Layers section", () => {
  test("is drawn by an element that adds no box, inside its own list item", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await mapPage.goto(ONE_LAYER);
    await mapPage.openMapOptions();

    const item = page.getByTestId("layer-earthquakes");
    expect(await item.evaluate((element) => element.localName)).toBe("li");
    expect(
      await item.evaluate((element) => element.parentElement?.localName),
    ).toBe("ul");
    expect(await item.evaluate((element) => element.children.length)).toBe(1);

    const host = item.locator("xpath=./*");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-layer-item-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    expect(
      await host.evaluate((element) =>
        [...element.children].map((child) => child.localName),
      ),
    ).toEqual([expect.stringMatching(/^mapcairn-switch-\d+$/), "div"]);
  });

  test("keeps focus on the layer's switch as it is turned on and off", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await mapPage.goto();
    await mapPage.openMapOptions();

    const toggle = mapPage.layersSection.getByRole("switch", {
      name: "Earthquakes",
      exact: true,
    });
    await toggle.focus();
    await page.keyboard.press("Space");

    await expect(toggle).toBeChecked();
    await expect(toggle).toBeFocused();
    await expect(page.getByTestId("layer-status-earthquakes")).toBeVisible();

    await page.keyboard.press("Space");

    await expect(toggle).not.toBeChecked();
    await expect(toggle).toBeFocused();
  });
});
