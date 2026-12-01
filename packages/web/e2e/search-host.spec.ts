// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { scriptSearch } from "./support/services";

const START = "#map=12.00/51.50000/-0.12000";

test.describe("the search pill", () => {
  test.use({ reducedMotion: "reduce" });

  test("is drawn by an element that adds no box, so its landmark is laid out as a child of the top-start slot", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);

    const landmark = mapPage.searchLandmark;
    await expect(landmark).toBeVisible();
    expect(await landmark.evaluate((element) => element.localName)).toBe("div");
    const host = landmark.locator("xpath=..");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-search-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    await expect(host.locator("xpath=..")).toHaveAttribute(
      "data-chrome",
      "top-start",
    );
  });

  test("keeps the combobox and the options it points at in one tree", async ({
    page,
    mapPage,
  }) => {
    await scriptSearch(page);
    await mapPage.goto(START);
    await mapPage.searchInput.fill("cape");
    await mapPage.searchInput.press("Enter");
    await expect(mapPage.searchOptions.first()).toBeVisible();

    await mapPage.searchInput.press("ArrowDown");

    const resolves = await mapPage.searchInput.evaluate((input) => {
      const controls = document.getElementById(
        input.getAttribute("aria-controls") ?? "",
      );
      const active = document.getElementById(
        input.getAttribute("aria-activedescendant") ?? "",
      );
      return (
        controls?.getAttribute("role") === "listbox" &&
        active?.getAttribute("role") === "option" &&
        controls.contains(active)
      );
    });
    expect(resolves).toBe(true);
  });
});
