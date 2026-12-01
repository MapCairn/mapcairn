// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { waitForStableLayout } from "./support/states";

/*
 * The helper the layout tests wait on. Under the fake clock of `fastCredits`,
 * `requestAnimationFrame` is a timer, so two reads of the boxes can agree while
 * the browser has not yet moved a box whose transition has started.
 */
test.use({ fastCredits: true });

/** Long enough for the helper to take its reads while the box has not moved. */
const MOVE_DELAY_MS = 1_000;

/** How far the box moves once its delay is over. */
const MOVE_PX = 100;

/** An endless animation, which the helper must not wait for. */
const SPINNER =
  "<style>@keyframes spin { to { rotate: 1turn } } #spinner { width: 10px; height: 10px; animation: spin 1s linear infinite }</style><div id='spinner'></div>";

test("waits for a box that a transition has yet to move", async ({ page }) => {
  await page.setContent(
    `${SPINNER}<div id="box" data-chrome="box" style="width: 10px; height: 10px; transition: transform 0.01ms linear ${MOVE_DELAY_MS}ms"></div>`,
  );
  const box = page.locator("#box");
  const left = () =>
    box.evaluate((element) => element.getBoundingClientRect().left);
  const before = await left();
  await box.evaluate((element, px) => {
    element.style.transform = `translateX(${px}px)`;
  }, MOVE_PX);

  await waitForStableLayout(page);

  expect(await left()).toBe(before + MOVE_PX);
});
