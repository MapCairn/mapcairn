// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { mockLayerProviders } from "./support/layers";
import { inspectChromeLayout } from "./support/layout";
import { collapseCredits, waitForStableLayout } from "./support/states";

/*
 * The bar on a short landscape screen at large text. The search pill, the bar
 * and the bottom row do not all fit at 200 percent text on 844 by 390, so the
 * bar scrolls inside the room it has instead of giving way, with a fade at the
 * end that has more, and every tool is reached: by touch, by scrolling the bar,
 * and by Tab, which scrolls it clear of the fade (WCAG 2.2 1.4.4). A sheet that
 * opens covers the bar on such a screen, so it keeps the height; the bar returns
 * when the sheet closes, with focus on the button that opened it.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

const LANDSCAPE_PHONE = { width: 844, height: 390 } as const;

/**
 * A landscape screen 360 px high, the least at 200 percent text where one whole
 * row of the bar is in view: the search pill (96 px) and the bottom row take
 * 249 px of the height, and a row of buttons with the bar's padding is 104 px.
 */
const LOW_LANDSCAPE = { width: 640, height: 360 } as const;

/** A layer with a key, so that the map key has something to show. */
const KEYED = "#layers=world-countries,earthquakes";

async function setTextSize(page: Page, percent: number): Promise<void> {
  await page.evaluate((value) => {
    document.documentElement.style.fontSize = `${value}%`;
  }, percent);
  await waitForStableLayout(page);
}

/** Opens the map at a size and text size, ready to read. */
async function openAt(
  page: Page,
  mapPage: MapPage,
  viewport: { width: number; height: number },
  percent: number,
  hash = "",
): Promise<void> {
  await mockLayerProviders(page);
  await page.setViewportSize(viewport);
  await mapPage.goto(hash);
  await collapseCredits(mapPage);
  await setTextSize(page, percent);
}

/** The bar's tool buttons, in order. */
function tools(mapPage: MapPage): Locator[] {
  return [
    mapPage.mapOptionsButton,
    mapPage.directionsButton,
    mapPage.drawButton,
    mapPage.settingsButton,
    mapPage.commandsButton,
  ];
}

/** How far the bar's scroller can scroll, which end has more, and whether its fade is drawn. */
function readScroller(page: Page) {
  return page
    .getByTestId("tool-bar")
    .locator("> div")
    .evaluate((scroller) => {
      const style = getComputedStyle(scroller);
      return {
        scrolls: scroller.scrollHeight > scroller.clientHeight,
        more: scroller.getAttribute("data-scroll-more"),
        faded: style.maskImage !== "none" || style.webkitMaskImage !== "none",
      };
    });
}

test("every tool in the bar is reachable on 844 by 390 at 200 percent text, and the bar says it scrolls", async ({
  page,
  mapPage,
}) => {
  await openAt(page, mapPage, LANDSCAPE_PHONE, 200);

  await expect(page.locator('[data-chrome="bar"]')).toHaveAttribute(
    "data-crowded",
    "false",
  );
  const report = await inspectChromeLayout(page);
  const context = JSON.stringify(report.boxes);
  expect(report.overlaps, context).toEqual([]);
  expect(report.outside, context).toEqual([]);
  expect(report.obscured, context).toEqual([]);

  const pill = await mapPage.searchLandmark.boundingBox();
  const bar = await mapPage.toolBar.boundingBox();
  if (!(pill && bar)) {
    throw new Error("The search pill or the bar has no box.");
  }
  expect(bar.y, "the bar starts below the search pill").toBeGreaterThanOrEqual(
    pill.y + pill.height,
  );
  expect(
    bar.y + bar.height,
    "the bar ends inside the screen",
  ).toBeLessThanOrEqual(LANDSCAPE_PHONE.height);

  const atRest = await readScroller(page);
  expect(atRest.scrolls, "the bar holds more than it shows").toBe(true);
  expect(atRest.more, "the end with more says so").toBe("below");
  expect(atRest.faded, "the fade is drawn").toBe(true);

  for (const button of tools(mapPage)) {
    await button.focus();
    await expect(button).toBeInViewport({ ratio: 1 });
    await expect(button).toBeEnabled();
  }
  const atEnd = await readScroller(page);
  expect(atEnd.more, "the fade moves to the start once at the end").toBe(
    "above",
  );
});

test("one whole row of the bar is in view on 640 by 360 at 200 percent text, and every tool is reached", async ({
  page,
  mapPage,
}) => {
  await openAt(page, mapPage, LOW_LANDSCAPE, 200);

  await expect(page.locator('[data-chrome="bar"]')).toHaveAttribute(
    "data-crowded",
    "false",
  );
  await expect(mapPage.mapOptionsButton).toBeInViewport({ ratio: 1 });
  const report = await inspectChromeLayout(page);
  expect(report.overlaps, JSON.stringify(report.boxes)).toEqual([]);
  for (const button of tools(mapPage)) {
    await button.focus();
    await expect(button).toBeInViewport({ ratio: 1 });
  }
});

test("the map key gives way to the bar and never overlaps it on 844 by 390 at 200 percent text", async ({
  page,
  mapPage,
}) => {
  await openAt(page, mapPage, LANDSCAPE_PHONE, 200, KEYED);

  const report = await inspectChromeLayout(page);
  expect(report.overlaps, JSON.stringify(report.boxes)).toEqual([]);
  await expect(mapPage.mapKeySlot).toHaveAttribute("data-crowded", "true");
  await expect(mapPage.mapKey).toBeHidden();
  await expect(mapPage.mapOptionsButton).toBeVisible();
});

for (const { percent, shown } of [
  { percent: 100, shown: "its Map style row and Map shape" },
  { percent: 200, shown: "its title and Map style row" },
] as const) {
  test(`an open sheet has the room of the bar on 844 by 390 at ${percent} percent text`, async ({
    page,
    mapPage,
  }) => {
    await openAt(page, mapPage, LANDSCAPE_PHONE, percent);

    await mapPage.mapOptionsButton.click();
    await expect(mapPage.sheet).toHaveAttribute("data-state", "open");
    await waitForStableLayout(page);
    await expect(
      mapPage.toolBar,
      "the open sheet's title is the cue for the open tool",
    ).toBeHidden();
    await expect(
      mapPage.sheetHeading,
      `the sheet shows ${shown}`,
    ).toBeInViewport({
      ratio: 1,
    });
    await expect(mapPage.mapStyleToggle).toBeInViewport({ ratio: 1 });
    if (percent === 100) {
      await expect(mapPage.mapShape).toBeInViewport({ ratio: 1 });
    }
  });
}

/** The bar's tools that open a sheet, with how each one closes it again. */
const SHEET_OPENERS = [
  "mapOptionsButton",
  "directionsButton",
  "settingsButton",
] as const;

for (const opener of SHEET_OPENERS) {
  for (const closeWith of ["the Close button", "Escape"] as const) {
    test(`the bar returns, with focus on ${opener}, when its sheet is closed with ${closeWith} on 844 by 390`, async ({
      page,
      mapPage,
    }) => {
      await openAt(page, mapPage, LANDSCAPE_PHONE, 100);

      await mapPage[opener].click();
      await expect(mapPage.sheet).toHaveAttribute("data-state", "open");
      await expect(mapPage.toolBar).toBeHidden();

      if (closeWith === "Escape") {
        await page.keyboard.press("Escape");
      } else {
        await mapPage.sheetClose.click();
      }
      await expect(mapPage.sheet).not.toHaveAttribute("data-state", "open");
      await expect(mapPage.toolBar).toBeVisible();
      await expect(mapPage[opener]).toBeFocused();
    });
  }
}

test("Draw leaves the bar in place, and pressing it again puts focus back on it, on 844 by 390", async ({
  page,
  mapPage,
}) => {
  await openAt(page, mapPage, LANDSCAPE_PHONE, 100);

  await mapPage.drawButton.click();
  await expect(mapPage.drawButton).toHaveAttribute("aria-pressed", "true");
  await expect(mapPage.toolBar).toBeVisible();
  await mapPage.drawButton.click();
  await expect(mapPage.drawButton).toHaveAttribute("aria-pressed", "false");
  await expect(mapPage.drawButton).toBeFocused();
});

test("Escape closes the open sheet with focus on the map, while the bar is hidden, on 844 by 390 at 200 percent text", async ({
  page,
  mapPage,
}) => {
  await openAt(page, mapPage, LANDSCAPE_PHONE, 200);

  await mapPage.mapOptionsButton.click();
  await expect(mapPage.sheet).toHaveAttribute("data-state", "open");
  await expect(mapPage.toolBar).toBeHidden();
  const MAP_POINT = { x: 600, y: 200 } as const;
  await page.mouse.click(MAP_POINT.x, MAP_POINT.y);
  const focusInSheet = await page.evaluate(
    () =>
      document.activeElement?.closest('[data-chrome="sheet"]') !== null &&
      document.activeElement?.closest('[data-chrome="sheet"]') !== undefined,
  );
  expect(focusInSheet, "focus has left the sheet for the map").toBe(false);
  await page.keyboard.press("Escape");

  await expect(mapPage.sheet).not.toHaveAttribute("data-state", "open");
  await expect(mapPage.toolBar).toBeVisible();
  await expect(mapPage.mapOptionsButton).toBeVisible();
});
