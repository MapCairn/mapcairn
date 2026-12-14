// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { mockLayerProviders } from "./support/layers";
import { scriptSelection } from "./support/services";
import { collapseCredits, waitForStableLayout } from "./support/states";

/*
 * The spacing and alignment of the panel and the bar: one column for a
 * takeover's Back, a brand row that costs little, a Directions field and
 * travel times that fill their rows, one Settings subheading, one surface
 * width for the scale and zoom, a feature card with an even rhythm, and
 * equal bar columns (DESIGN.md, "Layout and slots"). Geometry is read from the
 * running page, in pixels, with a one pixel tolerance for subpixel layout.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

/** The tolerance, in px, for two edges to count as one. */
const ONE_PX = 1;

/** The gap, in px, between two fact lines of a card (`space.xxs`). */
const FACT_GAP_PX = 4;

const PANEL = { width: 1440, height: 900 } as const;
const PHONE = { width: 390, height: 844 } as const;
const NARROW = { width: 320, height: 568 } as const;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("The element has no box.");
  }
  return box;
}

/** The computed `font-size` of an element, in px. */
async function fontSize(locator: Locator): Promise<number> {
  return locator.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).fontSize),
  );
}

/** The computed `color` of an element. */
async function colour(locator: Locator): Promise<string> {
  return locator.evaluate((element) => getComputedStyle(element).color);
}

async function openQuakeCard(page: Page): Promise<void> {
  await expect(async () => {
    await page.keyboard.press("i");
    await expect(page.getByTestId("sheet-title")).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 20_000 });
}

test.describe("the panel's spacing", () => {
  test.use({ viewport: PANEL });

  test("a takeover's Back starts in the content column", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await collapseCredits(mapPage);
    await mapPage.openMapOptions();
    await mapPage.dropPinButton.click();
    await expect(mapPage.pinCard).toBeVisible();
    await waitForStableLayout(mapPage.page);
    const arrow = await boxOf(
      mapPage.page.getByTestId("sheet-back").locator("svg").first(),
    );
    const column = await boxOf(mapPage.pinCard);
    expect(Math.abs(arrow.x - column.x)).toBeLessThanOrEqual(ONE_PX);
  });

  test("the title starts where the brand row ends", async ({ mapPage }) => {
    await mapPage.goto();
    await collapseCredits(mapPage);
    await mapPage.settingsButton.click();
    await expect(mapPage.sheetBrand).toBeVisible();
    await waitForStableLayout(mapPage.page);
    const brand = await boxOf(mapPage.sheetBrand);
    const title = await boxOf(mapPage.page.getByTestId("sheet-title"));
    // The brand's box already holds its step above the title (`space.xs`), so
    // the title starts where the brand ends: Close shares both rows and adds
    // no height between them.
    expect(Math.abs(title.y - (brand.y + brand.height))).toBeLessThanOrEqual(
      ONE_PX,
    );
    // Close sits in its own column at the end of the brand row and the title.
    const close = await boxOf(mapPage.sheetClose);
    expect(close.x).toBeGreaterThanOrEqual(brand.x + brand.width - ONE_PX);
    expect(close.y).toBeGreaterThanOrEqual(brand.y - ONE_PX);
    expect(close.y + close.height).toBeLessThanOrEqual(
      title.y + title.height + ONE_PX,
    );
  });

  test("Directions: the field fills its row and the travel times share one", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await collapseCredits(mapPage);
    await mapPage.directionsButton.click();
    await waitForStableLayout(mapPage.page);
    const { page } = mapPage;
    const field = await boxOf(page.getByTestId("directions-search-input"));
    const submit = await boxOf(page.getByTestId("directions-search-submit"));
    const scroller = await boxOf(page.getByTestId("sheet-scroll"));
    expect(submit.x).toBeGreaterThanOrEqual(field.x);
    expect(submit.x + submit.width).toBeLessThanOrEqual(
      field.x + field.width + ONE_PX,
    );
    expect(field.x + field.width).toBeGreaterThan(
      scroller.x + scroller.width - 24,
    );

    const times = await page
      .getByTestId("directions-area-actions")
      .getByRole("button")
      .evaluateAll((buttons) =>
        buttons.map((button) => {
          const { y, width } = button.getBoundingClientRect();
          return { y: Math.round(y), width };
        }),
      );
    expect(times).toHaveLength(4);
    expect(new Set(times.map(({ y }) => y)).size).toBe(1);
    for (const { width } of times) {
      expect(Math.abs(width - (times[0]?.width ?? 0))).toBeLessThanOrEqual(
        ONE_PX,
      );
    }
  });

  test("Settings: Theme, Units and Privacy share one subheading and the privacy note is quiet", async ({
    mapPage,
  }) => {
    await mapPage.goto();
    await collapseCredits(mapPage);
    await mapPage.settingsButton.click();
    await waitForStableLayout(mapPage.page);
    const sheet = mapPage.sheet;
    const theme = await fontSize(sheet.getByText("Theme", { exact: true }));
    const units = await fontSize(sheet.getByText("Units", { exact: true }));
    const privacy = await fontSize(
      sheet.getByRole("heading", { name: "Privacy" }),
    );
    expect(units).toBe(theme);
    expect(privacy).toBe(theme);
    const note = sheet.getByTestId("settings-privacy-note");
    const hint = sheet.getByText("Default: on for mouse, off for touch.");
    expect(await fontSize(note)).toBe(await fontSize(hint));
    expect(await colour(note)).toBe(await colour(hint));
  });

  test("a feature card's buttons share a width, its facts keep a tight rhythm and no hairline trails", async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await scriptSelection(page);
    await mapPage.goto("#layers=earthquakes&map=6.00/31.65000/-104.41500");
    await mapPage.focusMap();
    await openQuakeCard(page);
    await waitForStableLayout(page);
    const show = await boxOf(page.getByTestId("feature-card-show"));
    const select = await boxOf(page.getByTestId("feature-card-select"));
    expect(Math.abs(show.width - select.width)).toBeLessThanOrEqual(ONE_PX);

    const lines = await page
      .getByTestId("feature-card-lines")
      .locator("p")
      .evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect()));
    expect(lines.length).toBeGreaterThan(1);
    const gaps = lines
      .slice(1)
      .map((line, index) => line.top - (lines[index]?.bottom ?? 0));
    for (const gap of gaps) {
      expect(gap).toBeLessThanOrEqual(FACT_GAP_PX + ONE_PX);
    }

    const border = await page
      .getByTestId("feature-card")
      .evaluate((card) => getComputedStyle(card).borderBlockEndWidth);
    expect(border).toBe("0px");
  });
});

test.describe("the bar", () => {
  for (const viewport of [PANEL, PHONE]) {
    test(`the bar's buttons are equal columns at ${viewport.width}px`, async ({
      page,
      mapPage,
    }) => {
      await page.setViewportSize(viewport);
      await mapPage.goto();
      await collapseCredits(mapPage);
      const widths = await mapPage.toolBar
        .getByRole("button")
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getBoundingClientRect().width),
        );
      expect(widths.length).toBeGreaterThanOrEqual(4);
      for (const width of widths) {
        expect(Math.abs(width - (widths[0] ?? 0))).toBeLessThanOrEqual(ONE_PX);
      }
    });
  }

  test("its buttons hold their words and stay inside the bar at 320px wide and 200% text", async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize(NARROW);
    await mapPage.goto();
    await collapseCredits(mapPage);
    await page.evaluate(() =>
      document.documentElement.style.setProperty("font-size", "200%"),
    );
    await waitForStableLayout(page);
    const bar = await boxOf(mapPage.toolBar);
    const buttons = await mapPage.toolBar
      .getByRole("button")
      .evaluateAll((elements) =>
        elements.map((element) => {
          const { left, right } = element.getBoundingClientRect();
          return {
            left,
            right,
            clipped: element.scrollWidth - element.clientWidth,
          };
        }),
      );
    for (const button of buttons) {
      expect(button.clipped).toBeLessThanOrEqual(ONE_PX);
      expect(button.left).toBeGreaterThanOrEqual(bar.x - ONE_PX);
      expect(button.right).toBeLessThanOrEqual(bar.x + bar.width + ONE_PX);
    }
  });
});

test.describe("the feature card at 320px wide and 200% text", () => {
  test("keeps its buttons whole, inside the card and one width", async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize(NARROW);
    await mockLayerProviders(page);
    await scriptSelection(page);
    await mapPage.goto("#layers=earthquakes&map=6.00/31.65000/-104.41500");
    await mapPage.focusMap();
    await page.evaluate(() =>
      document.documentElement.style.setProperty("font-size", "200%"),
    );
    await openQuakeCard(page);
    await waitForStableLayout(page);
    const card = await boxOf(page.getByTestId("feature-card"));
    const shown = await page
      .getByTestId("feature-card")
      .getByRole("button")
      .evaluateAll((elements) =>
        elements.map((element) => {
          const { left, right, width } = element.getBoundingClientRect();
          return {
            left,
            right,
            width,
            clipped: element.scrollWidth - element.clientWidth,
          };
        }),
      );
    expect(shown.length).toBeGreaterThanOrEqual(2);
    for (const button of shown) {
      expect(button.clipped).toBeLessThanOrEqual(ONE_PX);
      expect(button.left).toBeGreaterThanOrEqual(card.x - ONE_PX);
      expect(button.right).toBeLessThanOrEqual(card.x + card.width + ONE_PX);
      expect(
        Math.abs(button.width - (shown[0]?.width ?? 0)),
      ).toBeLessThanOrEqual(ONE_PX);
    }
  });
});
