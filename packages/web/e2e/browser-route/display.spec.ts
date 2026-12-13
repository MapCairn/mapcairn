// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, type Locator, type Page, test } from "@playwright/test";
import { mockThirdPartyServices } from "../support/network";

/*
 * The element's display rule is the stylesheet's, and it holds for any tag
 * name: a block once a map is drawn, below any rule of the page's own, and
 * never for an element that is `hidden`. The page (`pages/custom-tag.html`)
 * registers `site-map` and gives it a height and no `display`.
 */

/** Opens the page, adds a `site-map` element and waits until the map is drawn in it. */
async function drawnMap(page: Page): Promise<Locator> {
  await mockThirdPartyServices(page);
  await page.goto("/custom-tag.html");
  await page.waitForFunction(
    () => (window as unknown as { customTagReady?: boolean }).customTagReady,
  );
  await page.evaluate(() => {
    document.getElementById("host")?.append(document.createElement("site-map"));
  });
  const element = page.locator("site-map");
  await expect(element).toHaveAttribute("data-mapcairn", /.*/);
  return element;
}

function displayOf(element: Locator): Promise<string> {
  return element.evaluate((node) => getComputedStyle(node).display);
}

test.describe("the map's element under a tag name of the page's own", () => {
  test("is a block once the map is drawn, with no display rule on the page", async ({
    page,
  }) => {
    const element = await drawnMap(page);
    expect(await displayOf(element)).toBe("block");
    const box = await element.boundingBox();
    expect(box?.height).toBeGreaterThan(0);
  });

  test("is not shown while it is hidden, and is a block again when it is not", async ({
    page,
  }) => {
    const element = await drawnMap(page);
    await element.evaluate((node) => {
      node.toggleAttribute("hidden", true);
    });
    expect(await displayOf(element)).toBe("none");
    await element.evaluate((node) => {
      node.toggleAttribute("hidden", false);
    });
    expect(await displayOf(element)).toBe("block");
  });

  test("gives way to a page rule for display, which no layer or specificity of the stylesheet's can beat", async ({
    page,
  }) => {
    const element = await drawnMap(page);
    await page.addStyleTag({ content: "site-map { display: grid; }" });
    expect(await displayOf(element)).toBe("grid");
    await page.addStyleTag({ content: "site-map { display: none; }" });
    expect(await displayOf(element)).toBe("none");
  });
});
