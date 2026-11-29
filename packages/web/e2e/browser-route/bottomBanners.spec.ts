// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, test } from "@playwright/test";
import { CONNECTION_SETTLE_MS, TIMER_SLACK_MS } from "../support/timers";
import { openRoute, ROUTE_LANGUAGES, ROUTE_VIEWPORTS } from "./route";

/*
 * The status banners and a toolbar share the bottom-centre slot of the
 * element, and what the slot holds decides how much room the end stack has
 * for its zoom buttons. At phone size, with the draw toolbar open, the
 * element shows one banner at a time, so a connection notice and a location
 * error never take the room the zoom buttons need together. The page clock is
 * stepped past the connection notice's settle delay instead of waiting for it.
 */

const PHONE = ROUTE_VIEWPORTS[0];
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
      language: ROUTE_LANGUAGES[0],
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
    // The error for the press shows until the notice is ready.
    await expect(tryAgain).toBeVisible();
    await page.clock.runFor(CONNECTION_SETTLE_MS + TIMER_SLACK_MS);

    // Then the notice alone: one banner, and the zoom buttons keep their room.
    await expect(notice).toBeVisible();
    await expect(dismiss).toHaveCount(1);
    await expect(tryAgain).toHaveCount(0);
    await expect(mapPage.zoomInButton).toBeVisible();
    await expect(mapPage.zoomOutButton).toBeVisible();

    // The error for the press comes back when the notice goes.
    await dismiss.click();
    await expect(tryAgain).toBeVisible();
    await expect(notice).toHaveCount(0);
    await context.setOffline(false);
  });
}
