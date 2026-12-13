// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { PANEL_MIN_WIDTH } from "@mapcairn/core";
import { expect, test } from "./fixtures";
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

      const endStack = page.getByTestId("end-stack");
      if (viewport.width < PANEL_MIN_WIDTH) {
        await expect(endStack).toBeHidden();
        await page.keyboard.press("Escape");
        await expect(mapPage.searchOptions).toHaveCount(0);
        await expect(endStack).toBeVisible();
      } else {
        await expect(endStack).toBeVisible();
      }
    });
  }
}
