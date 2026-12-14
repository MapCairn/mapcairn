// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";

/*
 * In a box about 300 px high the credits popover, shown by itself for the
 * first five seconds, uses the room beside the end stack. It must not cover
 * the controls it sits beside: the bar under the search pill (where its
 * inline start would reach it), the search pill, the end stack's buttons or
 * the readout. These specs run with the real first showing, so `fastCredits`
 * is off.
 */
test.use({ reducedMotion: "reduce", fastCredits: false });

/** The sizes under test, from a narrow phone on its side to a short wide window. */
const BOXES = [
  { width: 360, height: 320 },
  { width: 400, height: 300 },
  { width: 480, height: 300 },
  { width: 600, height: 300 },
  { width: 700, height: 360 },
] as const;

/** A pixel, for the fractions a layout leaves. */
const SLACK = 1;

/** Whether two boxes share any area. */
function overlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return (
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > SLACK &&
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > SLACK
  );
}

/**
 * The popover's box once its placement has settled: the chrome writes the
 * rooms and the popover moves beside the end stack after it first draws, so the
 * box is read until two reads a frame apart agree. (`data-settled` is not set
 * under reduced motion, which these specs use.)
 */
async function settledBox(locator: Locator) {
  let last = "";
  await expect
    .poll(async () => {
      const now = JSON.stringify(await locator.boundingBox());
      const same = now === last;
      last = now;
      return same;
    })
    .toBe(true);
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("the popover has a box");
  }
  return box;
}

for (const size of BOXES) {
  test(`the credits popover in its first showing covers no control in a ${size.width} by ${size.height} box`, async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize(size);
    await mapPage.goto("");
    await expect(mapPage.creditsRegion).toBeVisible();

    const popover = await settledBox(mapPage.creditsRegion);
    const controls: Locator[] = [
      mapPage.toolBar,
      mapPage.searchLandmark,
      mapPage.zoomInButton,
      mapPage.zoomOutButton,
      mapPage.locateButton,
    ];
    for (const control of controls) {
      // A control that gives way in a short box is not drawn, and is not covered.
      if (!(await control.isVisible())) {
        continue;
      }
      const box = await control.boundingBox();
      if (box === null) {
        throw new Error("a visible control has a box");
      }
      expect(overlap(popover, box)).toBe(false);
    }
  });
}

test("the credits popover keeps its full room where it does not reach the bar", async ({
  page,
  mapPage,
}) => {
  await page.setViewportSize({ width: 700, height: 360 });
  await mapPage.goto("");
  await expect(mapPage.creditsRegion).toBeVisible();

  const popover = await settledBox(mapPage.creditsRegion);
  const bar = await mapPage.toolBar.boundingBox();
  if (bar === null) {
    throw new Error("the bar has a box");
  }
  // Beside the bar, not under it: it starts level with the bar's top.
  expect(popover.x).toBeGreaterThanOrEqual(bar.x + bar.width);
  expect(popover.y).toBeLessThanOrEqual(bar.y + SLACK);
});
