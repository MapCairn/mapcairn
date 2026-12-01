// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { waitForStableLayout } from "./support/states";

/*
 * The helper the layout tests wait on, against transitions made up for the
 * purpose. A transition holds its box at the start until the browser draws the
 * frame that starts it. A test cannot make the browser draw that frame late,
 * so a transition delay stands in: either way the box has not moved, reads of
 * it agree, and the helper has to wait for the transition itself.
 */

/** How long a made-up transition holds its box: many reads of the helper. */
const MOVE_DELAY_MS = 1_000;

/** A transition that is still running long after the helper has given up. */
const OUTLASTING_MS = 60_000;

/** How far the box moves. */
const MOVE_PX = 100;

/** An endless animation, which the helper must not wait for. */
const SPINNER =
  "<style>@keyframes spin { to { rotate: 1turn } } #spinner { width: 10px; height: 10px; animation: spin 1s linear infinite }</style><div id='spinner'></div>";

/**
 * Shows a box with `transition` and starts it moving by {@link MOVE_PX}.
 * Returns a reader of the box's left edge and where that edge is to end up.
 */
async function startMove(page: Page, transition: string) {
  await page.setContent(
    `${SPINNER}<div id="box" data-chrome="box" style="width: 10px; height: 10px; transition: ${transition}"></div>`,
  );
  const box = page.locator("#box");
  const left = () =>
    box.evaluate((element) => element.getBoundingClientRect().left);
  const end = (await left()) + MOVE_PX;
  await box.evaluate((element, px) => {
    element.style.transform = `translateX(${px}px)`;
  }, MOVE_PX);
  return { left, end };
}

test("waits for a box that a transition has yet to move", async ({ page }) => {
  const box = await startMove(
    page,
    `transform 0.01ms linear ${MOVE_DELAY_MS}ms`,
  );

  await waitForStableLayout(page);

  expect(await box.left()).toBe(box.end);
});

test("carries on when a transition it waits for is cancelled", async ({
  page,
}) => {
  const box = await startMove(page, `transform ${OUTLASTING_MS}ms linear`);
  // Taking the transition away cancels it and puts the box at its end.
  await page.evaluate((delay) => {
    setTimeout(() => {
      const element = document.getElementById("box");
      if (element) {
        element.style.transition = "none";
      }
    }, delay);
  }, MOVE_DELAY_MS);

  await waitForStableLayout(page);

  expect(await box.left()).toBe(box.end);
});

test("says the layout never settled when a transition outlasts it", async ({
  page,
}) => {
  await startMove(page, `transform ${OUTLASTING_MS}ms linear`);

  await expect(waitForStableLayout(page)).rejects.toThrow(
    "the layout never settled",
  );
});
