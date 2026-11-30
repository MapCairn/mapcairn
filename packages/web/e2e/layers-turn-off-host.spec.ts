// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { RAINFALL } from "./support/catalogueLayers";
import { mockLayerProviders } from "./support/layers";
import { scriptCatalogue } from "./support/services";

/** A permalink with two layers on, in different groups. */
const TWO_LAYERS = "#layers=earthquakes,imagery&earthquakes.window=week";

/** How long a scripted catalogue answer is held back. */
const HOLD_MS = 30_000;

test.describe("the Turn off actions and the catalogue status", () => {
  test.use({ reducedMotion: "reduce" });

  test("are drawn by elements that add no box, so each sits in the Layers section as before", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await mapPage.goto(TWO_LAYERS);
    await mapPage.openMapOptions();

    const allHost = mapPage.turnOffAllButton.locator("xpath=../..");
    expect(await allHost.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-turn-off-row-\d+$/,
    );
    await expect(allHost).toHaveCSS("display", "contents");
    expect(
      await allHost.evaluate(
        (element) => element.parentElement?.dataset.testid,
      ),
    ).toBe("sheet-section-layers");

    const groupButton = mapPage.layersSection.getByRole("button", {
      name: /^Turn off 1 in /,
    });
    const groupHost = groupButton.first().locator("xpath=../..");
    expect(await groupHost.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-turn-off-row-\d+$/,
    );
    await expect(groupHost).toHaveCSS("display", "contents");
    expect(
      await groupHost.evaluate((element) => element.parentElement?.localName),
    ).toBe("div");
  });

  test("draw the catalogue status in an element that adds no box", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.clock.install();
    await scriptCatalogue(page, ["fail", [RAINFALL]], HOLD_MS);
    await mapPage.goto();
    await mapPage.openMapOptions();
    await page.clock.runFor(HOLD_MS);

    const host = page.getByTestId("catalogue-status").locator("xpath=..");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-catalogue-status-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    expect(
      await host.evaluate((element) => element.parentElement?.dataset.testid),
    ).toBe("sheet-section-layers");
  });
});
