// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { collapseCredits, waitForStableLayout } from "./support/states";

/** Paris, at a zoom where a few hundred pixels is a few hundred metres. */
const START = "#map=15.00/48.85660/2.35220";

/** Half the length of the crosshair's arms and its halo, which the toolbar must stay clear of. */
const CROSSHAIR_CLEARANCE_PX = 14;

/** Sub-pixel slack for boxes that sit on a fraction of a pixel. */
const PIXEL_SLACK = 1;

/** The most of a tall phone screen a finished line's toolbar may take. */
const TOOLBAR_AFTER_DONE_SHARE = 0.4;

test.use({ reducedMotion: "reduce", fastCredits: true });

/** The box of an element on the page. */
async function boxOf(locator: ReturnType<MapPage["page"]["locator"]>) {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error("The element has no box.");
  }
  return box;
}

/** Sets the root font size, as a browser's text size setting does. */
async function setTextSize(page: Page, percent: number): Promise<void> {
  await page.evaluate((value) => {
    document.documentElement.style.fontSize = `${value}%`;
  }, percent);
  await waitForStableLayout(page);
}

/** Two taps that make a line near the top of the map, clear of the chrome. */
async function tapTwoPoints(mapPage: MapPage): Promise<void> {
  const { width, height } = await mapPage.mapSize();
  await mapPage.tapMap(
    [width * 0.25, height * 0.3],
    [width * 0.5, height * 0.3],
  );
}

/** Checks the primary button is whole, in view, uncovered and outside every scrolling part. */
async function expectPrimaryPinned(
  mapPage: MapPage,
  context: string,
): Promise<void> {
  const primary = mapPage.drawPrimary;
  await expect(primary, context).toBeInViewport({ ratio: 1 });
  const state = await primary.evaluate((button) => {
    const box = button.getBoundingClientRect();
    const hit = document.elementFromPoint(
      (box.left + box.right) / 2,
      (box.top + box.bottom) / 2,
    );
    const toolbar = button.closest('[data-testid="draw-toolbar"]');
    const clip = toolbar?.getBoundingClientRect();
    return {
      covered: !(hit && button.contains(hit)),
      inScroller:
        button.closest('[data-testid="draw-toolbar-scroll"]') !== null,
      inside:
        clip !== undefined &&
        box.top >= clip.top - 1 &&
        box.bottom <= clip.bottom + 1,
      masked: getComputedStyle(button.parentElement ?? button).maskImage,
    };
  });
  expect(state, context).toEqual({
    covered: false,
    inScroller: false,
    inside: true,
    masked: "none",
  });
}

test.describe("the draw toolbar's room", () => {
  test("leaves the map centre clear on a 320 by 568 screen, with the primary button pinned", async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await mapPage.goto(START);
    await collapseCredits(mapPage);
    await mapPage.startDrawing();
    await tapTwoPoints(mapPage);
    await waitForStableLayout(page);

    const map = await boxOf(mapPage.host);
    const toolbar = await boxOf(mapPage.drawToolbar);
    expect(toolbar.y).toBeGreaterThanOrEqual(
      map.y + map.height / 2 + CROSSHAIR_CLEARANCE_PX - PIXEL_SLACK,
    );
    await expectPrimaryPinned(mapPage, "320x568, a line of two points");
    await expect(mapPage.drawMode.first()).toBeInViewport({ ratio: 1 });
  });

  test("keeps the primary button pinned at 200 percent text on a 320 by 568 screen", async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await mapPage.goto(START);
    await setTextSize(page, 200);
    await collapseCredits(mapPage);
    await mapPage.startDrawing();
    await tapTwoPoints(mapPage);
    await waitForStableLayout(page);

    await expectPrimaryPinned(mapPage, "320x568 at 200 percent");
    await mapPage.drawPrimary.click();
    await expect(mapPage.drawStatus).toHaveText("Line 1");
    await expectPrimaryPinned(mapPage, "320x568 at 200 percent, after Done");
  });

  test("shows a finished line's point controls in under 40 percent of a 390 by 844 screen", async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mapPage.goto(START);
    await collapseCredits(mapPage);
    await mapPage.startDrawing();
    await tapTwoPoints(mapPage);
    await mapPage.drawPrimary.click();
    await expect(mapPage.drawStatus).toHaveText("Line 1");
    await waitForStableLayout(page);

    await expect(mapPage.drawSelectedGroup).toBeVisible();
    const toolbar = await boxOf(mapPage.drawToolbar);
    expect(toolbar.height / 844).toBeLessThan(TOOLBAR_AFTER_DONE_SHARE);
    await expectPrimaryPinned(mapPage, "390x844 after Done");
  });
});

test.describe("what the toolbar says", () => {
  test("reads the name and the measures as one phrase, with no stray space before the comma", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.startDrawing();
    await tapTwoPoints(mapPage);
    await expect(mapPage.drawMeasure).toBeVisible();

    await expect(
      mapPage.drawStatus.locator("xpath=ancestor::p"),
    ).toMatchAriaSnapshot("- paragraph: /^Line 1, 2 points, [0-9.]+ k?m$/");

    await mapPage.drawToolbar.getByRole("radio", { name: "Circle" }).click();
    const { width, height } = await mapPage.mapSize();
    await mapPage.tapMap(
      [width * 0.3, height * 0.3],
      [width * 0.45, height * 0.3],
    );
    await expect(
      mapPage.drawStatus.locator("xpath=ancestor::p"),
    ).toMatchAriaSnapshot("- paragraph: /^Circle 1, [0-9.]+ k?m radius · .+$/");
  });

  test("announces the latest point of an area, counting every tap", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.startDrawingAreas();
    const { width, height } = await mapPage.mapSize();
    // Clear of the bar, which wraps to a second row on a wide screen.
    await mapPage.tapMap(
      [width * 0.4, height * 0.3],
      [width * 0.55, height * 0.3],
      [width * 0.55, height * 0.42],
      [width * 0.4, height * 0.42],
    );
    await expect(mapPage.drawStatus).toHaveText("Area 1, 4 points");
    await expect
      .poll(async () => (await mapPage.announcements()).at(-1))
      .toMatch(/^Point 4 added to Area 1\. Area /);
  });

  test("announces a circle's radius when its second tap finishes it", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.startDrawing();
    await mapPage.drawToolbar.getByRole("radio", { name: "Circle" }).click();
    const { width, height } = await mapPage.mapSize();
    await mapPage.tapMap(
      [width * 0.3, height * 0.3],
      [width * 0.45, height * 0.3],
    );
    await expect
      .poll(async () => (await mapPage.announcements()).at(-1))
      .toMatch(/^Circle 1 finished\. Radius [0-9.,]+ (kilo)?metres?, area /);
  });

  test("puts the hint and the primary button in agreement while a shape is finished", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.startDrawing();
    await tapTwoPoints(mapPage);
    await mapPage.drawPrimary.click();
    await expect(mapPage.drawPrimary).toHaveText("Done");
    await expect(mapPage.drawToolbar).not.toContainText(/then Finish/);
  });
});

test.describe("with the expanded sample language chosen", () => {
  test.use({ language: "en-XA" });

  test("shows the short labels of a selected line's and circle's buttons in the sample language", async ({
    mapPage,
    messages,
  }) => {
    await mapPage.goto(START);
    await mapPage.startDrawing();
    await mapPage.drawToolbar
      .getByRole("radio", { name: messages["tools.draw.mode.circle"] })
      .click();
    const { width, height } = await mapPage.mapSize();
    await mapPage.tapMap(
      [width * 0.3, height * 0.3],
      [width * 0.45, height * 0.3],
    );
    for (const key of [
      "tools.draw.smallerRadiusLabel",
      "tools.draw.largerRadiusLabel",
      "tools.draw.radiusToCentreLabel",
    ] as const) {
      await expect(
        mapPage.drawToolbar.getByText(messages[key], { exact: true }),
        key,
      ).toBeVisible();
    }

    await mapPage.drawToolbar
      .getByRole("radio", { name: messages["tools.draw.mode.line"] })
      .click();
    await tapTwoPoints(mapPage);
    await mapPage.drawPrimary.click();
    for (const key of [
      "tools.draw.shapesLabel",
      "tools.draw.insertPointLabel",
      "tools.draw.removePointLabel",
    ] as const) {
      await expect(
        mapPage.drawToolbar.getByText(messages[key], { exact: true }),
        key,
      ).toBeVisible();
    }
  });
});

test.describe("editing a drawn shape", () => {
  /** Draws an area, ends the tool with Done, and returns where its bottom edge is. */
  async function drawAreaAndClose(
    mapPage: MapPage,
  ): Promise<readonly [number, number]> {
    await mapPage.startDrawingAreas();
    const { width, height } = await mapPage.mapSize();
    const cx = Math.min(width / 2, 150);
    const cy = height * 0.4;
    await mapPage.tapMap([cx - 90, cy + 60], [cx + 90, cy + 60], [cx, cy - 70]);
    await mapPage.drawPrimary.click();
    await expect(mapPage.drawStatus).toHaveText("Area 1");
    await mapPage.drawPrimary.click();
    await expect(mapPage.drawToolbar).toHaveCount(0);
    return [cx, cy + 60];
  }

  test("selects a tapped shape and opens Draw on it, with the shape's own kind chosen", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    const edge = await drawAreaAndClose(mapPage);

    await mapPage.tapMap(edge);

    await expect(mapPage.drawToolbar).toBeVisible();
    await expect(mapPage.drawStatus).toHaveText("Area 1");
    await expect(
      mapPage.drawToolbar.getByRole("radio", { name: "Area" }),
    ).toBeChecked();
    await expect(mapPage.drawSelectedGroup).toBeVisible();
    await expect
      .poll(() => mapPage.announcements())
      .toContainEqual(expect.stringMatching(/^Area 1 selected\. 3 points/));
  });

  test("shows the kind of the selected shape even after another kind was chosen", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    const edge = await drawAreaAndClose(mapPage);
    await mapPage.startDrawing();
    await mapPage.drawToolbar.getByRole("radio", { name: "Line" }).click();
    await mapPage.drawPrimary.click();
    await expect(mapPage.drawToolbar).toHaveCount(0);

    await mapPage.tapMap(edge);

    await expect(
      mapPage.drawToolbar.getByRole("radio", { name: "Area" }),
    ).toBeChecked();
  });

  test("leaves a tap away from every shape to the map", async ({ mapPage }) => {
    await mapPage.goto(START);
    await drawAreaAndClose(mapPage);

    const { height } = await mapPage.mapSize();
    await mapPage.tapMap([60, height * 0.7]);

    await expect(mapPage.drawToolbar).toHaveCount(0);
  });

  test("leaves an open panel in place when a shape is tapped above it", async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mapPage.goto(START);
    const edge = await drawAreaAndClose(mapPage);
    await mapPage.openLayers();
    await waitForStableLayout(page);
    // The tap must land on the map above the sheet, or the test proves nothing.
    const map = await boxOf(mapPage.host);
    const sheet = await boxOf(mapPage.sheet);
    expect(map.y + edge[1]).toBeLessThan(sheet.y);

    await mapPage.tapMap(edge);

    await expect(mapPage.drawToolbar).toHaveCount(0);
    await expect(mapPage.sheet).toBeVisible();
  });

  test("moves focus to the shape's kind when a tap opens Draw, and back to the Draw button after Done", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    const edge = await drawAreaAndClose(mapPage);

    await mapPage.tapMap(edge);

    await expect(
      mapPage.drawToolbar.getByRole("radio", { name: "Area" }),
    ).toBeFocused();
    await mapPage.drawPrimary.click();
    await expect(mapPage.drawToolbar).toHaveCount(0);
    await expect(mapPage.drawButton).toBeFocused();
  });

  test("says the selection once when a tap opens Draw, as opening Draw from the bar says nothing of its own", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    const edge = await drawAreaAndClose(mapPage);
    const before = await mapPage.announcements();

    await mapPage.tapMap(edge);
    await expect(mapPage.drawToolbar).toBeVisible();

    await expect
      .poll(async () =>
        (await mapPage.announcements())
          .slice(before.length)
          .filter((text) => /^Area 1 selected\./.test(text)),
      )
      .toHaveLength(1);
    const said = (await mapPage.announcements()).slice(before.length);
    expect(said.filter((text) => /opened/i.test(text))).toEqual([]);
  });

  test("steps back with Escape, then closes Draw and returns focus to the Draw button", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(START);
    const edge = await drawAreaAndClose(mapPage);
    await mapPage.tapMap(edge);
    await expect(mapPage.drawSelectedGroup).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(mapPage.drawSelectedGroup).toHaveCount(0);
    await expect(mapPage.drawToolbar).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(mapPage.drawToolbar).toHaveCount(0);
    await expect(mapPage.drawButton).toBeFocused();
  });

  test("reaches a finished shape from the keyboard alone: the Draw button, Shapes, then its row", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(START);
    await drawAreaAndClose(mapPage);

    await mapPage.drawButton.focus();
    await page.keyboard.press("Enter");
    await expect(mapPage.drawToolbar).toBeVisible();
    await mapPage.drawShapesButton.focus();
    await page.keyboard.press("Enter");
    await expect(mapPage.shapesSection).toBeVisible();
    const row = page.getByTestId("shapes-row").first().getByRole("button");
    await row.focus();
    await page.keyboard.press("Enter");
    await expect(row).toHaveAttribute("aria-current", "true");
    await page.keyboard.press("Escape");

    await expect(mapPage.drawStatus).toHaveText("Area 1");
    await expect(
      mapPage.drawToolbar.getByRole("radio", { name: "Area" }),
    ).toBeChecked();
    await expect(mapPage.drawSelectedGroup).toBeVisible();
  });
});
