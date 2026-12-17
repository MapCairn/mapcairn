// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "@playwright/test";
import { pageTabKey } from "../support/keys";
import { CONNECTION_SETTLE_MS, TIMER_SLACK_MS } from "../support/timers";
import { openRoute, ROUTE_VIEWPORTS, type RouteLanguage } from "./route";

/*
 * The status banners and a toolbar share the bottom-centre slot of the
 * element, and what the slot holds decides how much room the end stack has
 * for its zoom buttons. With the draw toolbar open, the element shows one
 * banner at a time, the most recently raised, so a location error and the
 * connection notice never take the room the zoom buttons need together. A
 * banner never takes the zoom buttons away either: the stack judges them by
 * the room it would have without the status messages, so with the location
 * error alone, which is tall in the longer sample language, they stay and the
 * stack scrolls; Tab reaches them there. The
 * page clock is stepped past the connection notice's settle delay instead of
 * waiting for it. This folder runs in Chromium only (`playwright.config.ts`).
 */

/** The size the issue reports. */
const PHONE = ROUTE_VIEWPORTS[0];
/** A phone short enough that the banner leaves the end stack, now only Measure, Locate me and zoom, too little room. */
const SHORT_PHONE = { width: PHONE.width, height: 620 };
/** The longer sample language, so the banners are tall and the test does not lean on short English. */
const LANGUAGE: RouteLanguage = { tag: "en-XA", direction: "ltr" };
const TOOLS = ["search", "layers", "draw", "locate", "settings"] as const;

for (const theme of ["light", "dark"] as const) {
  test(`the element shows one banner at a time beside the draw toolbar at a phone size, the newest first, in the ${theme} theme`, async ({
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
      name: mapPage.messages["app.tryAgain"],
      exact: true,
    });
    // The error for the press is the only banner until the notice is ready.
    await expect(tryAgain).toBeVisible();
    await expect(notice).toHaveCount(0);

    // The notice is newer, so it leads alone, and the zoom buttons have room.
    await page.clock.runFor(CONNECTION_SETTLE_MS + TIMER_SLACK_MS);
    await expect(notice).toBeVisible();
    await expect(dismiss).toHaveCount(1);
    await expect(tryAgain).toHaveCount(0);
    await expect(mapPage.zoomInButton).toBeVisible();
    await expect(mapPage.zoomOutButton).toBeVisible();

    // The error for the press comes back when the notice goes.
    await dismiss.click();
    await expect(tryAgain).toBeVisible();
    await expect(dismiss).toHaveCount(1);
    await expect(notice).toHaveCount(0);
    await context.setOffline(false);
  });

  test(`the zoom buttons stay reachable beside the draw toolbar and a tall location error at a phone size in the ${theme} theme`, async ({
    page,
  }) => {
    await page.setViewportSize(SHORT_PHONE);
    const mapPage = await openRoute(page, {
      route: "element",
      language: LANGUAGE,
      theme,
      tools: TOOLS,
      locationFails: true,
    });
    await mapPage.drawButton.click();
    await expect(mapPage.zoomInButton).toBeVisible();
    const stack = page.getByTestId("end-stack");
    const heightBefore = (await stack.boundingBox())?.height ?? 0;

    await mapPage.locateButton.click();
    await expect(
      page.getByRole("button", {
        name: mapPage.messages["app.tryAgain"],
        exact: true,
      }),
    ).toBeVisible();

    // The banner takes room from the stack, which scrolls instead of dropping
    // the buttons.
    await expect
      .poll(async () => (await stack.boundingBox())?.height ?? 0)
      .toBeLessThan(heightBefore);
    await expect(stack).toHaveAttribute("data-zoom-yielded", "false");

    // The keyboard reaches Zoom in from Locate me, and the stack scrolls it
    // inside its own box, clear of the end where it fades.
    await mapPage.locateButton.focus();
    for (let presses = 0; presses < 8; presses += 1) {
      if (
        await mapPage.zoomInButton.evaluate(
          (el) => el === document.activeElement,
        )
      ) {
        break;
      }
      await page.keyboard.press(pageTabKey(page));
    }
    await expect(mapPage.zoomInButton).toBeFocused();
    const stackBox = await stack.boundingBox();
    const zoomBox = await mapPage.zoomInButton.boundingBox();
    expect(zoomBox && stackBox).toBeTruthy();
    expect(zoomBox?.y ?? 0).toBeGreaterThanOrEqual(stackBox?.y ?? 0);
    expect((zoomBox?.y ?? 0) + (zoomBox?.height ?? 0)).toBeLessThanOrEqual(
      (stackBox?.y ?? 0) + (stackBox?.height ?? 0),
    );
    await mapPage.zoomOutButton.scrollIntoViewIfNeeded();
    await expect(mapPage.zoomOutButton).toBeInViewport({ ratio: 1 });

    // With the banner dismissed, the group is still there and the stack has
    // its height back.
    await page
      .getByRole("button", {
        name: mapPage.messages["ui.dismiss"],
        exact: true,
      })
      .click();
    await expect(page.getByTestId("locate-error")).toHaveCount(0);
    await expect(mapPage.zoomInButton).toBeVisible();
    await expect(mapPage.zoomOutButton).toBeVisible();
    await expect(stack).toHaveAttribute("data-zoom-yielded", "false");
    await expect
      .poll(async () => (await stack.boundingBox())?.height ?? 0)
      .toBe(heightBefore);
  });
}
