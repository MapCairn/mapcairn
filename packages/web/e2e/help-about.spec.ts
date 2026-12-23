// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  BLOG_URL,
  DOCS_URL,
  SOURCE_REPOSITORY_URL,
} from "../src/constants/siteConfig";
import { expect, test } from "./fixtures";
import { PRODUCT_HEADLINE } from "./pages/ProductPage";
import { axeViolations, inspectControls } from "./support/a11y";
import { waitForStableLayout } from "./support/states";

/** Phone, tablet and desktop, the sizes the Help panel must fit. */
const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
] as const;

test.describe("the About block in Help", () => {
  test.use({ reducedMotion: "reduce" });

  test("names the license and links to the source code, in a new tab", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openSettings();

    const about = mapPage.page.getByTestId("help-about");
    await about.scrollIntoViewIfNeeded();
    await expect(
      about.getByRole("heading", { name: "About", level: 4 }),
    ).toBeVisible();
    await expect(about).toContainText("Open source software");
    await expect(about).toContainText("Apache-2.0");

    const link = about.getByRole("link", {
      name: "View the source code and license on GitHub (opens in a new tab)",
    });
    await expect(link).toHaveAttribute("href", SOURCE_REPOSITORY_URL);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  test("is drawn by an element that adds no box, so Help is laid out as a section of the sheet", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openSettings();

    const host = mapPage.page
      .getByTestId("sheet-section-help")
      .locator("xpath=..");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-help-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    const parent = await host.evaluate(
      (element) => element.parentElement?.dataset.testid,
    );
    expect(parent).toBe("sheet-content");
  });

  test("is reachable by keyboard and shows a focus ring", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openSettings();
    const about = mapPage.page.getByTestId("help-about");
    const home = about.getByRole("link", {
      name: "About MapCairn, the SDK behind this map",
    });
    const docs = about.getByRole("link", { name: "Documentation" });
    const blog = about.getByRole("link", { name: "Blog" });
    const link = about.getByRole("link", { name: /source code and license/ });
    // Help's own topics hold no control, so the one before the About block is
    // the privacy link at the end of Settings.
    const privacy = mapPage.sheet.getByRole("link", {
      name: "Privacy policy",
    });
    await privacy.focus();
    await expect(privacy).toBeFocused();
    await mapPage.page.keyboard.press("Tab");
    await expect(home).toBeFocused();
    for (const target of [docs, blog, link]) {
      await mapPage.page.keyboard.press("Tab");
      await expect(target).toBeFocused();
    }
    for (const target of [blog, docs, home, privacy]) {
      await mapPage.page.keyboard.press("Shift+Tab");
      await expect(target).toBeFocused();
    }
    for (const target of [home, docs, blog, link]) {
      await target.focus();
      const ring = await target.evaluate((element) => {
        const style = getComputedStyle(element);
        return style.outlineStyle !== "none" || style.boxShadow !== "none";
      });
      expect(ring).toBe(true);
    }
  });

  test("links the documentation and the blog, in the same tab, in the order a reader looks for them", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openSettings();
    const about = mapPage.page.getByTestId("help-about");
    await about.scrollIntoViewIfNeeded();

    const links = about.getByRole("link");
    await expect(links).toHaveText([
      "About MapCairn, the SDK behind this map",
      "Documentation",
      "Blog",
      /View the source code and license on GitHub/,
    ]);
    for (const [name, href] of [
      ["Documentation", DOCS_URL],
      ["Blog", BLOG_URL],
    ] as const) {
      const link = about.getByRole("link", { name });
      await expect(link).toHaveAttribute("href", href);
      await expect(link).not.toHaveAttribute("target");
    }
  });

  test("leads back to the product page, in the same tab", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.openSettings();
    const home = page
      .getByTestId("help-about")
      .getByRole("link", { name: "About MapCairn, the SDK behind this map" });
    await expect(home).not.toHaveAttribute("target");
    await home.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: PRODUCT_HEADLINE,
      }),
    ).toBeVisible();
  });

  test("is not in the Layers sheet", async ({ mapPage }) => {
    await mapPage.goto();
    await mapPage.openMapOptions();
    await expect(mapPage.page.getByTestId("help-about")).toHaveCount(0);
  });

  test("makes no request to GitHub", async ({ page, mapPage }) => {
    const requests: string[] = [];
    page.on("request", (request) => {
      const { hostname } = new URL(request.url());
      if (hostname === "github.com" || hostname.endsWith(".github.com")) {
        requests.push(request.url());
      }
    });
    await mapPage.goto();
    await mapPage.openSettings();
    await mapPage.page.getByTestId("help-about").scrollIntoViewIfNeeded();
    expect(requests).toEqual([]);
  });
});

test.describe("the About block in Help @a11y", () => {
  test.use({ reducedMotion: "reduce" });

  for (const viewport of VIEWPORTS) {
    for (const colorScheme of ["light", "dark"] as const) {
      test(`passes axe in ${colorScheme} at ${viewport.width}px @a11y`, async ({
        page,
        mapPage,
      }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ colorScheme });
        await mapPage.goto();
        await mapPage.openSettings();
        await page.getByTestId("help-about").scrollIntoViewIfNeeded();
        await waitForStableLayout(page);

        expect(await axeViolations(page)).toEqual([]);
        const controls = await inspectControls(page);
        expect(controls.unnamed).toEqual([]);
        expect(controls.tooSmall).toEqual([]);
      });
    }
  }
});
