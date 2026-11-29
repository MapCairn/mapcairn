// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, test } from "@playwright/test";
import { CONNECTION_SETTLE_MS, TIMER_SLACK_MS } from "../support/timers";
import { openRoute, type RouteLanguage } from "./route";

/*
 * The status banners and a toolbar share the bottom-centre slot of the
 * element, and what the slot holds decides how much room the end stack has
 * for its zoom buttons. With the draw toolbar open, the element shows one
 * banner at a time, so a location error and the connection notice never take
 * the room the zoom buttons need together. The page clock is stepped past the
 * connection notice's settle delay instead of waiting for it.
 */

/**
 * A phone's width and a little over a 390 by 844 phone's height: in the longer
 * sample language below, the location error alone leaves the zoom buttons
 * their room here, and the location error and the notice together do not.
 */
const PHONE = { width: 390, height: 940 } as const;
/** The longer sample language, so the banners are tall and the test does not lean on short English. */
const LANGUAGE: RouteLanguage = { tag: "en-XA", direction: "ltr" };
const TOOLS = ["search", "map-options", "draw", "locate", "settings"] as const;

for (const theme of ["light", "dark"] as const) {
  test(`the element shows one banner at a time beside the draw toolbar at a phone size, and keeps the zoom buttons, in the ${theme} theme`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize(PHONE);
    await page.clock.install();
    const mapPage = await openRoute(page, {
      route: "element",
      language: LANGUAGE,
      theme,
      tools: TOOLS,
      locationFails: true,
    });
    await mapPage.drawButton.click();
    await expect(mapPage.zoomInButton).toBeVisible();

    await context.setOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
    await mapPage.locateButton.click();
    const dismiss = page.getByRole("button", {
      name: mapPage.messages["ui.dismiss"],
      exact: true,
    });
    const notice = page.getByTestId("connection-notice");
    const tryAgain = page.getByRole("button", {
      name: mapPage.messages["app.banner.tryAgain"],
      exact: true,
    });
    await expect(tryAgain).toBeVisible();
    await page.clock.runFor(CONNECTION_SETTLE_MS + TIMER_SLACK_MS);

    // The notice is ready, and waits behind the error for the press.
    await expect(dismiss).toHaveCount(1);
    await expect(notice).toHaveCount(0);
    await expect(mapPage.zoomInButton).toBeVisible();
    await expect(mapPage.zoomOutButton).toBeVisible();

    await dismiss.click();
    await expect(notice).toBeVisible();
    await expect(dismiss).toHaveCount(1);
    await expect(tryAgain).toHaveCount(0);
    await expect(mapPage.zoomInButton).toBeVisible();
    await context.setOffline(false);
  });
}
