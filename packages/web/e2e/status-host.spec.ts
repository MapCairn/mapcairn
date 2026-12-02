// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { CONNECTION_SETTLE_MS, TIMER_SLACK_MS } from "./support/timers";

const START = "#map=12.00/51.50000/-0.12000";

test.describe("a status message", () => {
  test.use({ reducedMotion: "reduce", fastCredits: true });

  test("is drawn by an element that adds no box, so its message is laid out as a child of the bottom-centre slot", async ({
    page,
    context,
    mapPage,
  }) => {
    await mapPage.goto(START);
    await context.setOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
    await page.clock.runFor(CONNECTION_SETTLE_MS + TIMER_SLACK_MS);

    const message = page.getByTestId("connection-notice");
    await expect(message).toBeVisible();
    await expect(message).toHaveAttribute("data-status-message", "");
    const host = message.locator("xpath=..");
    expect(await host.evaluate((element) => element.localName)).toMatch(
      /^mapcairn-status-\d+$/,
    );
    await expect(host).toHaveCSS("display", "contents");
    await expect(host.locator("xpath=..")).toHaveAttribute(
      "data-chrome",
      "bottom-centre",
    );
  });
});
