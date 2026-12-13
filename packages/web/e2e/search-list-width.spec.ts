// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { PANEL_MIN_WIDTH } from "@mapcairn/core";
import { expect, test } from "./fixtures";
import { tabKey } from "./support/keys";
import { scriptSearch } from "./support/services";

/**
 * The results list hangs from the search pill and is as wide as the pill, on
 * a phone as on a tablet and a desktop. In the bottom-sheet layout it rides
 * over the end stack's column, so the end stack steps out of the way while the
 * list shows and comes back when it closes.
 */
const VIEWPORTS = [
  { name: "phone", width: 390, height: 844 },
  { name: "narrow phone", width: 320, height: 568 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 720 },
] as const;
const THEMES = ["light", "dark"] as const;
/** Presses of Tab from the search field to the end stack's first control: the pill's own buttons (Clear, Commands, Search) come first. */
const MAX_TABS_TO_END_STACK = 4;
/** Sub-pixel rounding of a layout. */
const SLACK = 1;

for (const theme of THEMES) {
  for (const viewport of VIEWPORTS) {
    test(`the results list is as wide as the pill on a ${viewport.name} in the ${theme} theme`, async ({
      page,
      mapPage,
    }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme: theme });
      await scriptSearch(page);
      await mapPage.goto();

      await mapPage.search("cape");
      await expect(mapPage.searchOptions.first()).toBeVisible();

      const pill = await page
        .locator('[data-chrome="top-start"]')
        .boundingBox();
      const list = await mapPage.searchPanel.boundingBox();
      expect(pill).not.toBeNull();
      expect(list).not.toBeNull();
      expect(Math.abs((list?.x ?? 0) - (pill?.x ?? 0))).toBeLessThanOrEqual(
        SLACK,
      );
      expect(
        Math.abs((list?.width ?? 0) - (pill?.width ?? 0)),
      ).toBeLessThanOrEqual(SLACK);

      const endStack = page.locator('[data-chrome="end-stack"]');
      if (viewport.width < PANEL_MIN_WIDTH) {
        await expect(endStack).toHaveCSS("opacity", "0");
        await page.keyboard.press("Escape");
        await expect(mapPage.searchOptions).toHaveCount(0);
        await expect(endStack).toHaveCSS("opacity", "1");
      } else {
        await expect(endStack).toBeVisible();
      }
    });
  }
}

for (const theme of THEMES) {
  test(`Tab from the search field with the list open reaches the first control of the end stack, which comes back, in the ${theme} theme`, async ({
    page,
    mapPage,
    browserName,
  }) => {
    await page.setViewportSize(VIEWPORTS[0]);
    await page.emulateMedia({ colorScheme: theme });
    await scriptSearch(page);
    await mapPage.goto();
    await mapPage.search("cape");
    await expect(mapPage.searchOptions.first()).toBeVisible();
    const endStack = page.locator('[data-chrome="end-stack"]');
    await expect(endStack).toHaveCSS("opacity", "0");
    const firstControl = endStack.getByRole("button").first();

    for (
      let presses = 0;
      presses < MAX_TABS_TO_END_STACK &&
      !(await firstControl.evaluate((el) => el === document.activeElement));
      presses += 1
    ) {
      await page.keyboard.press(tabKey(browserName));
    }

    await expect(firstControl).toBeFocused();
    await expect(mapPage.searchOptions).toHaveCount(0);
    await expect(endStack).toHaveCSS("opacity", "1");
  });
}
