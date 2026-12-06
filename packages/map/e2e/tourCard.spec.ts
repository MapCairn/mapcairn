// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "@playwright/test";
import { axeViolations, inspectControls } from "../../web/e2e/support/a11y";
import { inspectChromeLayout } from "../../web/e2e/support/layout";
import { TourCardPage } from "./pages/TourCardPage";
import { viewportDetails } from "./pages/viewportDetails";

/** A small phone, a phone, and a desktop: both layouts of the chrome. */
const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
] as const;

/*
 * The first-visit tour card in the chrome's layout, in the fixture's second
 * page (e2e/fixture/tour-card.html): a whole map over fake services, given a
 * tour. The reference site gives its map no tour, so this is where a browser
 * checks the card a host's tour draws.
 */
test.describe("tour card layout state", () => {
  test.use({ reducedMotion: "reduce" });

  for (const viewport of VIEWPORTS) {
    test(
      `the welcome card sits in its slot, clear of the rest of the chrome, at ${viewport.width}x${viewport.height}`,
      viewportDetails(viewport),
      async ({ page }) => {
        await page.setViewportSize(viewport);
        const tour = new TourCardPage(page);
        await tour.goto();

        await expect(tour.card).toHaveAccessibleName("New to this map?");
        // The element that draws the card adds no box, so the card's region is
        // laid out as a child of the chrome's tour slot.
        const host = tour.card.locator("xpath=..");
        await expect(host).toHaveCSS("display", "contents");
        await expect(host.locator("xpath=..")).toHaveAttribute(
          "data-chrome",
          "tour",
        );
        await expect(tour.slot).toHaveAttribute("data-crowded", "false");
        // The credits hold their first showing back while the card is up.
        await expect(tour.credits).toHaveAttribute("data-intro-held", "true");
        const layout = await inspectChromeLayout(page);
        expect(layout.boxes.map((box) => box.name)).toContain("tour");
        expect(layout.overlaps, JSON.stringify(layout.boxes)).toEqual([]);
        expect(layout.outside).toEqual([]);
        expect(layout.obscured).toEqual([]);
      },
    );
  }

  test("taking the tour focuses the first step's heading and rings its control", async ({
    page,
  }) => {
    const tour = new TourCardPage(page);
    await tour.goto();
    await tour.card.getByRole("button", { name: "Take the tour" }).click();
    await expect(
      tour.card.getByRole("heading", { name: "Turn on a layer" }),
    ).toBeFocused();
    await expect(
      page.getByRole("button", { name: "Layers", exact: true }),
    ).toHaveAttribute("data-tour-highlight", "true");
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`passes axe and the control checks in the ${colorScheme} theme @a11y`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      const tour = new TourCardPage(page);
      await tour.goto();
      // The scan is of the theme asked for, not of the default.
      await expect(page.locator("html")).toHaveCSS("color-scheme", colorScheme);
      expect(await axeViolations(page)).toEqual([]);
      const controls = await inspectControls(page);
      expect(controls.unnamed).toEqual([]);
      expect(controls.tooSmall).toEqual([]);
    });
  }
});
