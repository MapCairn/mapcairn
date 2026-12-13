// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { axeViolations } from "./support/a11y";
import { mockLayerProviders } from "./support/layers";
import { waitForStableLayout } from "./support/states";

/*
 * The Layers section's groups: a heading labels the layers under it, a layer
 * that is on shows its status line and one closed disclosure, and a disclaimer
 * the layers of a group share is said once.
 */

/** Phone, tablet and desktop. */
const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
] as const;

/** Layers from four groups, two of them GDACS layers that share a disclaimer. */
const LAYERS = [
  "earthquakes",
  "volcano-alerts",
  "flood-alerts",
  "cyclones",
  "imagery",
  "world-countries",
] as const;

const GDACS_DISCLAIMER = "GDACS alerts are automatic estimates";

/** The space a group heading has above and below it, and the hairline above its group. */
interface HeadingSpace {
  readonly heading: string;
  /** From the end of the previous group, or the start of the list, to the heading's row. */
  readonly above: number;
  /** From the heading's row to the first layer under it. */
  readonly below: number;
  readonly hairline: boolean;
}

/** Measures the space round each group heading in the Layers section. */
function headingSpaces(page: Page): Promise<HeadingSpace[]> {
  return page.evaluate(() => {
    const section = document.querySelector(
      "[data-testid='sheet-section-layers']",
    );
    // A group heading sits in a header inside a group that holds the list of its layers; the Order on the map heading does not.
    const headings = [
      ...(section?.querySelectorAll("h2, h3, h4, h5, h6") ?? []),
    ].filter((heading) =>
      heading.parentElement?.parentElement?.querySelector(":scope > ul"),
    );
    return headings.map((heading, index) => {
      const header = heading.parentElement as HTMLElement;
      const group = header.parentElement as HTMLElement;
      const before = group.previousElementSibling;
      const list = group.querySelector("ul") as HTMLElement;
      const aboveEdge =
        before === null
          ? (group.parentElement as HTMLElement).getBoundingClientRect().top
          : before.getBoundingClientRect().bottom;
      return {
        heading: heading.textContent ?? "",
        above: header.getBoundingClientRect().top - aboveEdge,
        below:
          list.getBoundingClientRect().top -
          header.getBoundingClientRect().bottom,
        hairline: index > 0 && getComputedStyle(group).borderTopWidth !== "0px",
      };
    });
  });
}

for (const viewport of VIEWPORTS) {
  for (const colorScheme of ["light", "dark"] as const) {
    test.describe(`the Layers groups in ${colorScheme} at ${viewport.width}px`, () => {
      test.use({ reducedMotion: "reduce" });

      test.beforeEach(async ({ page, mapPage }) => {
        await mockLayerProviders(page);
        await page.setViewportSize(viewport);
        await page.emulateMedia({ colorScheme });
        await mapPage.goto(`#layers=${LAYERS.join(",")}`);
        await mapPage.openLayers();
        await waitForStableLayout(page);
      });

      test("a heading sits nearer its own layers than the group before, under a hairline", async ({
        page,
      }) => {
        const spaces = await headingSpaces(page);
        expect(spaces.length).toBeGreaterThanOrEqual(4);
        for (const [index, space] of spaces.entries()) {
          expect(space.hairline, `${space.heading} hairline`).toBe(index > 0);
          if (index > 0) {
            expect(space.above, space.heading).toBeGreaterThan(space.below);
          }
        }
      });

      test("a layer that is on keeps its details closed and says a shared disclaimer once", async ({
        page,
      }) => {
        await expect(
          page.locator("[data-testid^='layer-details-'][open]"),
        ).toHaveCount(0);
        await expect(
          page.locator("[data-testid^='layer-details-']").first(),
        ).toBeAttached();
        // Flood alerts and Cyclones are in one group and share a disclaimer; Volcano alerts, in another group, says it again.
        await expect(
          page.getByTestId("layer-flood-alerts").getByText(GDACS_DISCLAIMER),
        ).toHaveCount(1);
        await expect(
          page.getByTestId("layer-cyclones").getByText(GDACS_DISCLAIMER),
        ).toHaveCount(0);
        await expect(
          page.getByTestId("layer-volcano-alerts").getByText(GDACS_DISCLAIMER),
        ).toHaveCount(1);
      });

      test("fades the content under the title once it has scrolled", async ({
        page,
      }) => {
        const scroller = page.getByTestId("sheet-scroll");
        await scroller.evaluate((element) => {
          element.scrollTop = 200;
        });
        await expect(scroller).toHaveAttribute(
          "data-scroll-more",
          /above|both/,
        );
        const mask = await scroller.evaluate((element) => {
          const style = getComputedStyle(element);
          return style.maskImage || style.webkitMaskImage;
        });
        expect(mask).not.toBe("none");
      });

      test("passes axe @a11y", async ({ page }) => {
        expect(await axeViolations(page)).toEqual([]);
      });
    });
  }
}

test.describe("the more-below cue of the Layers sheet on a phone", () => {
  test.use({ reducedMotion: "reduce" });

  test("is not drawn at peek, where the sheet shows little of its content", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(VIEWPORTS[0]);
    await mapPage.goto(`#layers=${LAYERS.join(",")}`);
    await mapPage.openLayers();
    const handle = page.getByRole("button", { name: /resize/i });
    for (const _ of [0, 1]) {
      if ((await mapPage.sheet.getAttribute("data-detent")) !== "peek") {
        await handle.press("ArrowDown");
      }
    }
    await expect(mapPage.sheet).toHaveAttribute("data-detent", "peek");
    await expect(page.getByTestId("sheet-scroll")).toHaveAttribute(
      "data-scroll-more",
      "below",
    );
    await expect(page.getByTestId("sheet-more")).toBeHidden();
  });
});
