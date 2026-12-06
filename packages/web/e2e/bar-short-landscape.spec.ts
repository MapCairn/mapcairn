// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { mockLayerProviders } from "./support/layers";
import { inspectChromeLayout } from "./support/layout";
import { collapseCredits, waitForStableLayout } from "./support/states";

/*
 * The bar on a short landscape screen at large text. The search pill, the bar
 * and the bottom row do not all fit at 200 percent text on 844 by 390, so the
 * bar scrolls inside the room it has instead of giving way, and every tool is
 * reached: by touch, by scrolling the bar, and by Tab, which scrolls it clear
 * of the fade (WCAG 2.2 1.4.4).
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

const LANDSCAPE_PHONE = { width: 844, height: 390 } as const;

async function setTextSize(page: Page, percent: number): Promise<void> {
  await page.evaluate((value) => {
    document.documentElement.style.fontSize = `${value}%`;
  }, percent);
  await waitForStableLayout(page);
}

test("every tool in the bar is reachable on 844 by 390 at 200 percent text", async ({
  page,
  mapPage,
}) => {
  await mockLayerProviders(page);
  await page.setViewportSize(LANDSCAPE_PHONE);
  await mapPage.goto();
  await collapseCredits(mapPage);
  await setTextSize(page, 200);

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

  for (const button of [
    mapPage.mapOptionsButton,
    mapPage.directionsButton,
    mapPage.drawButton,
    mapPage.settingsButton,
    mapPage.commandsButton,
  ]) {
    await button.focus();
    await expect(button).toBeInViewport({ ratio: 1 });
    await expect(button).toBeEnabled();
  }
});

for (const { percent, shown } of [
  { percent: 100, shown: "its Map style row and Map shape" },
  { percent: 200, shown: "its Map style row" },
] as const) {
  test(`an open sheet has the room of the bar on 844 by 390 at ${percent} percent text, and the bar returns with focus on Layers when it closes`, async ({
    page,
    mapPage,
  }) => {
    await mockLayerProviders(page);
    await page.setViewportSize(LANDSCAPE_PHONE);
    await mapPage.goto();
    await collapseCredits(mapPage);
    await setTextSize(page, percent);

    await mapPage.mapOptionsButton.click();
    await expect(mapPage.sheet).toHaveAttribute("data-state", "open");
    await waitForStableLayout(page);
    await expect(
      mapPage.toolBar,
      "the open sheet's title is the cue for the open tool",
    ).toBeHidden();
    await expect(
      mapPage.mapStyleToggle,
      `the sheet shows ${shown}`,
    ).toBeInViewport({ ratio: 1 });
    if (percent === 100) {
      await expect(mapPage.mapShape).toBeInViewport({ ratio: 1 });
    }

    await page.keyboard.press("Escape");
    await expect(mapPage.sheet).not.toHaveAttribute("data-state", "open");
    await expect(mapPage.toolBar).toBeVisible();
    await expect(mapPage.mapOptionsButton).toBeFocused();
  });
}
