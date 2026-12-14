// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { axeViolations } from "./support/a11y";
import { mockLayerProviders } from "./support/layers";
import { collapseCredits, waitForStableLayout } from "./support/states";

/*
 * The credits popover scrolls when its rows (44 px each) are taller than the
 * room beside the end stack, and says so with the chevron the other scrollers
 * draw (DESIGN.md, "Layout and slots"): there is a cue while more is below, a
 * row brought into view by Tab stops clear of it, and it is gone at the end.
 */
test.use({ reducedMotion: "reduce", fastCredits: true });

/** Six layers on, so the popover holds seven rows with the basemap's. */
const KEYED_LAYERS =
  "#layers=earthquakes,volcano-alerts,fire-alerts,drought-alerts,flood-alerts,cyclones&map=15.00/48.85660/2.35220";

/** The sizes under test (tablets, and a short phone in the sheet layout), and whether the seven rows overflow the room the popover has there. */
const TABLETS = [
  { width: 820, height: 680, scrolls: false },
  { width: 820, height: 600, scrolls: false },
  { width: 820, height: 440, scrolls: true },
  { width: 390, height: 360, scrolls: true },
] as const;

/** A pixel, for the fractions a layout leaves. */
const SLACK = 1;

for (const theme of ["light", "dark"] as const) {
  for (const size of TABLETS) {
    test.describe(`the credits popover on a ${size.width} by ${size.height} tablet, in the ${theme} theme`, () => {
      test.beforeEach(async ({ page, mapPage }) => {
        await page.emulateMedia({ colorScheme: theme });
        await mockLayerProviders(page);
        await page.setViewportSize(size);
        await mapPage.goto(KEYED_LAYERS);
        await collapseCredits(mapPage);
        await mapPage.creditsButton.click();
        await expect(mapPage.creditsRegion).toBeVisible();
        await waitForStableLayout(page);
      });

      if (!size.scrolls) {
        test("draws no cue while every row fits", async ({ page, mapPage }) => {
          await expect(mapPage.creditsRegion).toHaveAttribute(
            "data-scroll-more",
            "none",
          );
          await expect(page.getByTestId("credits-more")).toBeHidden();
        });
      }

      if (size.scrolls) {
        test("says that rows are hidden while it scrolls, and not at the end", async ({
          page,
          mapPage,
        }) => {
          const region = mapPage.creditsRegion;
          const cue = page.getByTestId("credits-more");

          await expect(region).toHaveAttribute("data-scroll-more", "below");
          await expect(cue).toBeVisible();
          const cueBox = await cue.boundingBox();
          const regionBox = await region.boundingBox();
          if (cueBox === null || regionBox === null) {
            throw new Error("the cue and the popover have boxes");
          }
          expect(cueBox.y).toBeGreaterThanOrEqual(regionBox.y - SLACK);
          expect(cueBox.y + cueBox.height).toBeLessThanOrEqual(
            regionBox.y + regionBox.height + SLACK,
          );

          await region.evaluate((element) => {
            element.scrollTo({ top: element.scrollHeight });
          });
          await expect(region).toHaveAttribute("data-scroll-more", "above");
          await expect(cue).toBeHidden();
        });

        test("keeps a row it scrolls to by Tab clear of the cue", async ({
          page,
          mapPage,
        }) => {
          const links = mapPage.creditsRegion.getByRole("link");
          const cue = page.getByTestId("credits-more");
          // Focus starts on the first link as the popover opens; Tab walks the rest.
          await expect(links.first()).toBeFocused();
          const count = await links.count();
          for (let index = 0; index < count; index += 1) {
            const link = links.nth(index);
            await expect(link).toBeFocused();
            await waitForStableLayout(page);
            if (await cue.isVisible()) {
              const cueBox = await cue.boundingBox();
              const linkBox = await link.boundingBox();
              if (cueBox === null || linkBox === null) {
                throw new Error("the cue and the link have boxes");
              }
              expect(
                linkBox.y + linkBox.height,
                `link ${index} ends above the cue`,
              ).toBeLessThanOrEqual(cueBox.y + SLACK);
            }
            await page.keyboard.press("Tab");
          }
        });
      }

      test("has no accessibility violations @a11y", async ({ page }) => {
        expect(await axeViolations(page)).toEqual([]);
      });
    });
  }
}
