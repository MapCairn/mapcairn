// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "@playwright/test";

/*
 * The display rule of `styles.css`, which sits in the `mapcairn` cascade
 * layer, in a real browser (e2e/fixture/display.html): an element that carries
 * the mount's marker is a block under a tag name the stylesheet does not know.
 * A rule of the app's own for `display` wins when it is in no layer or in a
 * layer ordered after `mapcairn`, and loses when it is in a layer ordered
 * before it, which the guides say. `hidden` still hides the element.
 */

const DISPLAYS = {
  plain: "block",
  early: "block",
  late: "grid",
  unlayered: "flex",
  hidden: "none",
} as const;

test.describe("the layer's display rule for an element that holds a map", () => {
  for (const [kind, display] of Object.entries(DISPLAYS)) {
    test(`${kind}: display is ${display}`, async ({ page }) => {
      await page.goto("/display.html");
      const element = page.locator(`site-map[data-case="${kind}"]`);
      await expect(element).toHaveCount(1);
      expect(
        await element.evaluate((node) => getComputedStyle(node).display),
      ).toBe(display);
    });
  }
});
