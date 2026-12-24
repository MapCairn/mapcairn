// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFile } from "node:fs/promises";
import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { copiedText, scriptClipboard } from "./support/services";
import { collapseCredits, waitForStableLayout } from "./support/states";

/** Paris, at a zoom where a few hundred pixels is a few hundred meters. */
const START = "#map=15.00/48.85660/2.35220";

/** Where a handle is on the page, from its center. */
async function centerOf(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error("The handle has no box.");
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * How far from the right edge the drag of a handle to the right may reach
 * before it runs under the end stack, which runs down that edge to about the
 * middle of a phone: the stack's width and inset, and the 60 px a handle
 * keeps from it, with room for the farthest drag the tests make.
 */
const END_STACK_ROOM = 300;

/**
 * The x of the middle of a triangle, clear of the chrome: at least 150 px in,
 * so its left vertex (90 px to the left) is 60 px from the edge, and on a
 * phone left of center so that dragging the right vertex stays out from under
 * the end stack.
 */
const triangleCenterX = (width: number): number =>
  Math.min(width / 2, Math.max(150, width - END_STACK_ROOM));

/**
 * The x of a circle's center: 60 px in at least, and on a phone left of
 * center, because its radius handle sits to the right and is dragged farther.
 */
const circleCenterX = (width: number): number =>
  Math.min(width / 2, Math.max(60, width - END_STACK_ROOM));

/** Three taps that make a triangle near the middle of the map, clear of the chrome. */
async function triangleTaps(
  mapPage: MapPage,
): Promise<(readonly [number, number])[]> {
  const { width, height } = await mapPage.mapSize();
  const cx = triangleCenterX(width);
  const cy = height * 0.4;
  return [
    [cx - 90, cy + 60],
    [cx + 90, cy + 60],
    [cx, cy - 70],
  ];
}

async function drawTriangle(mapPage: MapPage): Promise<void> {
  await mapPage.startDrawingAreas();
  await mapPage.tapMap(...(await triangleTaps(mapPage)));
  await expect(mapPage.drawStatus).toHaveText("Area 1, 3 points");
  await mapPage.drawPrimary.click();
  await expect(mapPage.drawStatus).toHaveText("Area 1");
}

/** The `points` of the shape's polygon, which change when a vertex moves. */
async function outline(mapPage: MapPage): Promise<string> {
  return (
    (await mapPage.drawShapes
      .first()
      .locator("polygon")
      .last()
      .getAttribute("points")) ?? ""
  );
}

/**
 * The toolbar and the bottom slots above it must not move when the first
 * measure appears (#288): the readout row reserves a line for the status and
 * one for the measures from the start, so the measure never adds height, in
 * either language, on the smallest screen and with enlarged text.
 */
const MEASURE_APPEARS_CASES = [
  { name: "a phone", width: 390, height: 844, fontSize: null },
  { name: "a small phone", width: 320, height: 568, fontSize: null },
  {
    name: "a phone with text at 150 percent",
    width: 390,
    height: 844,
    fontSize: "150%",
  },
] as const;

for (const language of ["en"] as const) {
  test.describe(`draw readout (${language})`, () => {
    test.use({
      reducedMotion: "reduce",
      fastCredits: true,
      language: null,
    });

    for (const { name, width, height, fontSize } of MEASURE_APPEARS_CASES) {
      test(`keeps the toolbar and the bottom slots still when the first measure appears on ${name}`, async ({
        page,
        mapPage,
      }) => {
        await page.setViewportSize({ width, height });
        await mapPage.goto(START);
        await collapseCredits(mapPage);
        if (fontSize !== null) {
          await page.evaluate((size) => {
            document.documentElement.style.fontSize = size;
          }, fontSize);
        }
        await mapPage.startDrawingAreas();
        const map = await mapPage.mapSize();
        const first: [number, number] = [map.width * 0.3, map.height * 0.3];
        const second: [number, number] = [map.width * 0.5, map.height * 0.3];
        const third: [number, number] = [map.width * 0.4, map.height * 0.2];
        const layout = async () => {
          await waitForStableLayout(page);
          const boxes = await Promise.all(
            [
              mapPage.drawToolbar,
              page.locator('[data-chrome="bottom-end"]'),
            ].map((locator) => locator.boundingBox()),
          );
          return boxes.map((box) => [box?.y, box?.height]);
        };

        await mapPage.tapMap(first);
        await expect(mapPage.drawUndo).toBeEnabled();
        await expect(mapPage.drawMeasure).toHaveCount(0);
        const withoutMeasure = await layout();

        await mapPage.tapMap(second);
        await expect(mapPage.drawMeasure).toBeVisible();
        expect(await layout()).toEqual(withoutMeasure);

        await mapPage.tapMap(third);
        await expect(mapPage.drawMeasure).toContainText("·");
        expect(await layout()).toEqual(withoutMeasure);
      });
    }
  });
}

/**
 * The toolbar and the bottom slots above it must not move when the primary
 * button changes from Done to Finish at the first point (#295): the longer
 * label gets its room from the start, on a phone, a small phone, a tablet and
 * a phone with text at 150 percent. The room is reserved by an invisible copy
 * of the other label, so the button's accessible name and text must stay the
 * one visible label.
 */
const LABEL_CHANGES_CASES = [
  { name: "a phone", width: 390, height: 844, fontSize: null },
  { name: "a small phone", width: 320, height: 568, fontSize: null },
  { name: "a tablet", width: 820, height: 1180, fontSize: null },
  {
    name: "a phone with text at 150 percent",
    width: 390,
    height: 844,
    fontSize: "150%",
  },
] as const;

/** The primary button's labels, idle first and then while a shape is drawn. */
const PRIMARY_LABELS = {
  en: { idle: "Done", drawing: "Finish" },
} as const;

/** The position of each shape switch option that these tests draw with. */
const SHAPE_OPTION = { Line: 0, Area: 1 } as const;

for (const language of ["en"] as const) {
  test.describe(`draw primary button (${language})`, () => {
    test.use({
      reducedMotion: "reduce",
      fastCredits: true,
      language: null,
    });

    for (const { name, width, height, fontSize } of LABEL_CHANGES_CASES) {
      for (const shape of ["Area", "Line"] as const) {
        test(`keeps the toolbar and the bottom slots still when Done becomes Finish on ${name} drawing a ${shape.toLowerCase()}`, async ({
          page,
          mapPage,
        }) => {
          await page.setViewportSize({ width, height });
          await mapPage.goto(START);
          await collapseCredits(mapPage);
          if (fontSize !== null) {
            await page.evaluate((size) => {
              document.documentElement.style.fontSize = size;
            }, fontSize);
          }
          await mapPage.startDrawing();
          await mapPage.drawToolbar
            .getByTestId("draw-mode")
            .getByRole("radio")
            .nth(SHAPE_OPTION[shape])
            .click();
          const map = await mapPage.mapSize();
          const first: [number, number] = [map.width * 0.3, map.height * 0.3];
          const second: [number, number] = [map.width * 0.5, map.height * 0.3];
          const third: [number, number] = [map.width * 0.4, map.height * 0.2];
          const layout = async () => {
            await waitForStableLayout(page);
            const boxes = await Promise.all(
              [
                mapPage.drawToolbar,
                page.locator('[data-chrome="bottom-end"]'),
              ].map((locator) => locator.boundingBox()),
            );
            return boxes.map((box) => [box?.y, box?.height]);
          };

          const labels = PRIMARY_LABELS[language];
          const named = (label: string) =>
            mapPage.drawToolbar.getByRole("button", {
              name: label,
              exact: true,
            });
          const expectOnlyLabel = async (shown: string, hidden: string) => {
            await expect(named(shown)).toHaveCount(1);
            await expect(named(hidden)).toHaveCount(0);
            expect(await mapPage.drawPrimary.textContent()).toBe(shown);
          };

          await expectOnlyLabel(labels.idle, labels.drawing);
          const idle = await layout();

          await mapPage.tapMap(first);
          await expect(mapPage.drawUndo).toBeEnabled();
          await expectOnlyLabel(labels.drawing, labels.idle);
          expect(await layout()).toEqual(idle);

          await mapPage.tapMap(second, third);
          await expect(mapPage.drawMeasure).toBeVisible();
          expect(await layout()).toEqual(idle);
        });
      }
    }
  });
}

test.describe("draw", () => {
  test.use({ reducedMotion: "reduce" });

  test("opens a toolbar with focus on the shape type, and is one tool at a time", async ({
    mapPage,
    isMobile,
  }) => {
    await mapPage.goto(START);
    await expect(mapPage.drawToolbar).toHaveCount(0);
    await expect(mapPage.drawButton).toHaveAttribute("aria-pressed", "false");

    await mapPage.startDrawing();
    if (!isMobile) {
      // On a phone the toolbar takes the bar's place, so the button is not there to read.
      await expect(mapPage.drawButton).toHaveAttribute("aria-pressed", "true");
    }
    await expect(mapPage.drawToolbar.locator(":focus")).toHaveCount(1);
    await expect(mapPage.drawStatus).toHaveText("Nothing drawn yet");

    if (isMobile) {
      // On a phone the toolbar takes the bar's place until Done.
      await mapPage.drawPrimary.click();
    } else {
      await mapPage.directionsButton.click();
      await expect(mapPage.drawButton).toHaveAttribute("aria-pressed", "false");
    }
    await expect(mapPage.drawToolbar).toHaveCount(0);

    await mapPage.startDrawing();
    if (!isMobile) {
      await expect(mapPage.directionsButton).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    }
  });

  test("draws a polygon by tapping the map and shows its area and perimeter", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.startDrawingAreas();
    const taps = await triangleTaps(mapPage);
    await mapPage.tapMap(taps[0] as [number, number]);
    await expect(mapPage.drawStatus).toHaveText("Area 1, 1 point");
    await mapPage.tapMap(
      taps[1] as [number, number],
      taps[2] as [number, number],
    );
    await expect(mapPage.drawStatus).toHaveText("Area 1, 3 points");
    await expect(mapPage.drawMeasure).toContainText(/(ha|m²).*·.*(m|km)$/);
    await expect(mapPage.drawShapes.first()).toHaveAttribute(
      "data-done",
      "false",
    );

    await mapPage.drawPrimary.click();
    await expect(mapPage.drawShapes.first()).toHaveAttribute(
      "data-done",
      "true",
    );
    await expect(mapPage.drawPrimary).toHaveText("Done");
    await expect
      .poll(() => mapPage.announcements())
      .toContainEqual(expect.stringMatching(/^Area 1 finished\. Area /));
  });

  test("draws a polygon with the keyboard alone", async ({ page, mapPage }) => {
    await mapPage.goto(START);
    await mapPage.startDrawingAreas();
    await mapPage.focusMap();
    await page.keyboard.press(" ");
    await expect(mapPage.drawStatus).toHaveText("Area 1, 1 point");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press(" ");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press(" ");
    await expect(mapPage.drawStatus).toHaveText("Area 1, 3 points");
    await page.keyboard.press("Enter");
    await expect(mapPage.drawStatus).toHaveText("Area 1");
    await expect(mapPage.drawMeasure).toContainText(/ha|m²/);
  });

  test("refuses to finish a polygon whose edges cross, and says why", async ({
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.startDrawingAreas();
    const { width, height } = await mapPage.mapSize();
    const cx = width / 2;
    const cy = height * 0.4;
    await mapPage.tapMap(
      [cx - 80, cy - 60],
      [cx + 80, cy + 60],
      [cx + 80, cy - 60],
      [cx - 80, cy + 60],
    );
    await mapPage.drawPrimary.click();
    await expect(mapPage.drawShapes.first()).toHaveAttribute(
      "data-done",
      "false",
    );
    await expect
      .poll(() => mapPage.announcements())
      .toContainEqual(expect.stringMatching(/^The edges cross\./));
  });

  test("moves a vertex by dragging its handle, without panning the map", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(START);
    await drawTriangle(mapPage);
    const second = mapPage.drawHandles.and(
      page.locator('[data-handle-id$=":v:1"]'),
    );
    const first = mapPage.drawHandles.and(
      page.locator('[data-handle-id$=":v:0"]'),
    );
    const before = await outline(mapPage);
    const firstBefore = await centerOf(first);
    const grab = await centerOf(second);
    await page.mouse.move(grab.x, grab.y);
    await page.mouse.down();
    await page.mouse.move(grab.x + 30, grab.y - 20, { steps: 4 });
    await page.mouse.move(grab.x + 60, grab.y - 40, { steps: 4 });
    await page.mouse.up();

    expect(await outline(mapPage)).not.toBe(before);
    const moved = await centerOf(second);
    expect(moved.x).toBeCloseTo(grab.x + 60, -1);
    expect(moved.y).toBeCloseTo(grab.y - 40, -1);
    const firstAfter = await centerOf(first);
    expect(firstAfter.x).toBeCloseTo(firstBefore.x, 0);
    expect(firstAfter.y).toBeCloseTo(firstBefore.y, 0);
    // The press on the handle did not add a point, so the shape has three.
    await expect(
      mapPage.drawHandles.and(page.locator('[data-handle-kind="vertex"]')),
    ).toHaveCount(3);
    await expect(page.getByTestId("draw-selected-label")).toContainText(
      "Point 2 of 3",
    );
  });

  test("moves a vertex with the arrow keys, one step for the whole run", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.startDrawingAreas();
    const { width, height } = await mapPage.mapSize();
    const cx = width / 2;
    const cy = height * 0.4;
    await mapPage.tapMap(
      [cx - 90, cy + 60],
      [cx + 90, cy + 60],
      [cx + 90, cy - 70],
      [cx - 90, cy - 70],
    );
    await mapPage.drawPrimary.click();
    await page.getByRole("button", { name: "Next point" }).click();
    await expect(page.getByTestId("draw-selected-label")).toContainText(
      "Point 1 of 4",
    );
    const vertex = mapPage.drawHandles.and(
      page.locator('[data-handle-id$=":v:0"]'),
    );
    const before = await centerOf(vertex);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Shift+ArrowDown");
    const after = await centerOf(vertex);
    expect(after.x - before.x).toBeCloseTo(16, 0);
    expect(after.y - before.y).toBeCloseTo(32, 0);

    await mapPage.drawUndo.click();
    const undone = await centerOf(vertex);
    expect(undone.x).toBeCloseTo(before.x, 0);
    expect(undone.y).toBeCloseTo(before.y, 0);

    await page.getByRole("button", { name: "Next point" }).click();
    await page.keyboard.press("Delete");
    await expect(page.getByTestId("draw-selected-label")).toContainText("of 3");
    await expect(
      mapPage.drawHandles.and(page.locator('[data-handle-kind="vertex"]')),
    ).toHaveCount(3);
  });

  test("adds a vertex by pressing a midpoint handle", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(START);
    await drawTriangle(mapPage);
    const midpoint = mapPage.drawHandles.and(
      page.locator('[data-handle-kind="midpoint"]'),
    );
    await expect(midpoint).toHaveCount(3);
    const at = await centerOf(midpoint.first());
    await page.mouse.click(at.x, at.y);
    await expect(
      mapPage.drawHandles.and(page.locator('[data-handle-kind="vertex"]')),
    ).toHaveCount(4);
    await expect(page.getByTestId("draw-selected-label")).toContainText(
      "Point 2 of 4",
    );
    await expect(mapPage.drawShapes).toHaveCount(1);
  });

  test("adds a vertex at the map center with a button, as the keyboard way to insert", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(START);
    await drawTriangle(mapPage);
    await page.getByRole("button", { name: "Next point" }).click();
    await page
      .getByRole("button", { name: "Add after this point, at the map center" })
      .click();
    await expect(page.getByTestId("draw-selected-label")).toContainText(
      "Point 2 of 4",
    );
  });

  test("undo and redo step through the edits", async ({ mapPage }) => {
    await mapPage.goto(START);
    await drawTriangle(mapPage);
    await mapPage.drawUndo.click();
    await expect(mapPage.drawStatus).toHaveText("Area 1, 3 points");
    await mapPage.drawUndo.click();
    await expect(mapPage.drawStatus).toHaveText("Area 1, 2 points");
    await mapPage.drawRedo.click();
    await expect(mapPage.drawStatus).toHaveText("Area 1, 3 points");
  });

  test("drops an unfinished shape when another tool opens, but keeps it while the sheet is open over it", async ({
    page,
    mapPage,
    isMobile,
  }) => {
    test.skip(
      isMobile,
      "On a phone the drawing toolbar takes the bar's place, so Directions cannot be pressed over it.",
    );
    await mapPage.goto(START);
    await mapPage.startDrawingAreas();
    const taps = await triangleTaps(mapPage);
    const twoTaps = [taps[0], taps[1]] as [
      readonly [number, number],
      readonly [number, number],
    ];
    await mapPage.tapMap(...twoTaps);
    await expect(mapPage.drawStatus).toHaveText("Area 1, 2 points");
    await mapPage.directionsButton.click();
    await mapPage.startDrawingAreas();
    await expect(mapPage.drawStatus).toHaveText("Nothing drawn yet");

    await mapPage.tapMap(...twoTaps);
    await mapPage.drawShapesButton.click();
    await expect(mapPage.sheet).toHaveAttribute("data-state", "open");
    await page.keyboard.press("Escape");
    // The dropped shape used up Area 1, so this one is Area 2.
    await expect(mapPage.drawStatus).toHaveText("Area 2, 2 points");
  });

  test("cancels a shape that is being drawn", async ({ mapPage }) => {
    await mapPage.goto(START);
    await mapPage.startDrawingAreas();
    const taps = await triangleTaps(mapPage);
    await mapPage.tapMap(
      taps[0] as [number, number],
      taps[1] as [number, number],
    );
    await expect(mapPage.drawRemove).toHaveAccessibleName("Cancel shape");
    await mapPage.drawRemove.click();
    await expect(mapPage.drawStatus).toHaveText("Nothing drawn yet");
    await expect(mapPage.drawShapes).toHaveCount(0);
    await expect(mapPage.drawRemove).toHaveAccessibleName("Delete shape");
  });

  test("Escape steps back: vertex, shape, then the tool, and returns focus to Draw", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(START);
    await drawTriangle(mapPage);
    await page.getByRole("button", { name: "Next point" }).click();
    await expect(page.getByTestId("draw-selected-label")).toContainText(
      "Point 1 of 3",
    );
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("draw-selected-label")).toContainText(
      "3 points",
    );
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("draw-selected-group")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(mapPage.drawToolbar).toHaveCount(0);
    await expect(mapPage.drawButton).toBeFocused();
    // The finished shape stays on the map when the tool closes.
    await expect(mapPage.drawShapes).toHaveCount(1);
    await expect(mapPage.drawHandles).toHaveCount(0);
  });

  test("draws a circle by center and radius, and changes the radius by button", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.startDrawing();
    await page.getByRole("radio", { name: "Circle" }).click();
    const { width, height } = await mapPage.mapSize();
    const cx = circleCenterX(width);
    const cy = height * 0.4;
    await mapPage.tapMap([cx, cy], [cx + 110, cy]);
    await expect(mapPage.drawStatus).toHaveText("Circle 1");
    await expect(mapPage.drawMeasure).toContainText(/radius/);
    // The group is named for what its buttons change, not by the shape's name the status line already says.
    await expect(page.getByTestId("draw-selected-label")).toHaveText("Radius");
    const radiusHandle = mapPage.drawHandles.and(
      page.locator('[data-handle-kind="radius"]'),
    );
    await expect(radiusHandle).toHaveCount(1);
    const before = await mapPage.drawMeasure.textContent();
    await page.getByRole("button", { name: "Larger radius" }).click();
    await page.getByRole("button", { name: "Larger radius" }).click();
    await expect(mapPage.drawMeasure).not.toHaveText(before ?? "");
    // Drag the radius handle outwards.
    const grab = await centerOf(radiusHandle);
    const after = await mapPage.drawMeasure.textContent();
    await page.mouse.move(grab.x, grab.y);
    await page.mouse.down();
    await page.mouse.move(grab.x + 40, grab.y, { steps: 4 });
    await page.mouse.up();
    await expect(mapPage.drawMeasure).not.toHaveText(after ?? "");
  });

  test("keeps shapes through a basemap change", async ({ mapPage }) => {
    await mapPage.goto(START);
    await drawTriangle(mapPage);
    // On a phone the toolbar takes the bar's place, so close the tool first:
    // the first Escape leaves the selected shape, the second ends drawing.
    await mapPage.page.keyboard.press("Escape");
    await mapPage.page.keyboard.press("Escape");
    await expect(mapPage.drawToolbar).toHaveCount(0);
    await mapPage.mapOptionsButton.click();
    await expect(mapPage.sheet).toHaveAttribute("data-state", "open");
    await mapPage.chooseBasemap("Positron");
    await expect(mapPage.drawShapes).toHaveCount(1);
    await expect(mapPage.drawShapes.first()).toHaveAttribute(
      "data-done",
      "true",
    );
  });

  test.describe("export and sharing", () => {
    test("downloads GeoJSON, CSV and WKT from the Shapes section", async ({
      page,
      mapPage,
    }) => {
      await mapPage.goto(START);
      await drawTriangle(mapPage);
      await mapPage.drawShapesButton.click();
      await expect(mapPage.sheet).toHaveAttribute("data-state", "open");
      await expect(mapPage.shapesSection).toBeVisible();
      await expect(mapPage.shapesSection.getByTestId("shapes-row")).toHaveCount(
        1,
      );

      const geojson = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download GeoJSON" }).click();
      const geojsonFile = await geojson;
      expect(geojsonFile.suggestedFilename()).toBe("mapcairn-shapes.geojson");
      const collection = JSON.parse(
        await readFile((await geojsonFile.path()) as string, "utf8"),
      );
      expect(collection.type).toBe("FeatureCollection");
      expect(collection.features).toHaveLength(1);
      expect(collection.features[0].geometry.type).toBe("Polygon");
      expect(collection.features[0].properties.area_m2).toBeGreaterThan(1000);

      const csv = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download CSV" }).click();
      const csvFile = await csv;
      expect(csvFile.suggestedFilename()).toBe("mapcairn-shapes.csv");
      const text = await readFile((await csvFile.path()) as string, "utf8");
      expect(text.split("\r\n")[0]).toBe(
        "id,type,area_m2,length_m,geometry,radius_m,center_lng,center_lat",
      );
      expect(text.split("\r\n")[1]).toMatch(/^shape-1,polygon,[\d.]+,[\d.]+,"/);
      await expect(page.getByTestId("shapes-feedback")).toContainText(
        "mapcairn-shapes.csv",
      );

      const wkt = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download WKT" }).click();
      const wktFile = await wkt;
      expect(wktFile.suggestedFilename()).toBe("mapcairn-shapes.wkt");
      const wktText = await readFile((await wktFile.path()) as string, "utf8");
      expect(wktText).toMatch(/^POLYGON \(\(/);
      await expect(page.getByTestId("shapes-feedback")).toContainText(
        "mapcairn-shapes.wkt",
      );
    });

    test("closing the sheet goes back to the draw tool, with focus on Shapes", async ({
      page,
      mapPage,
    }) => {
      await mapPage.goto(START);
      await drawTriangle(mapPage);
      await mapPage.drawShapesButton.click();
      await expect(mapPage.sheet).toHaveAttribute("data-state", "open");
      await expect(mapPage.drawToolbar).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(mapPage.sheet).toHaveAttribute("data-state", "closed");
      await expect(mapPage.drawToolbar).toBeVisible();
      await expect(mapPage.drawShapesButton).toBeFocused();
    });

    test("Settings over an unfinished shape resumes it with focus on Shapes", async ({
      page,
      mapPage,
      isMobile,
    }) => {
      test.skip(
        isMobile,
        "The drawing toolbar takes the bar's place on a phone.",
      );
      await mapPage.goto(START);
      await mapPage.startDrawingAreas();
      const taps = await triangleTaps(mapPage);
      await mapPage.tapMap(...taps.slice(0, 2));
      await expect(mapPage.drawStatus).toHaveText("Area 1, 2 points");

      await mapPage.settingsButton.click();
      await expect(mapPage.settingsHeading).toBeVisible();
      await expect(mapPage.drawToolbar).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(mapPage.sheet).toHaveAttribute("data-state", "closed");
      await expect(mapPage.drawStatus).toHaveText("Area 1, 2 points");
      await expect(mapPage.drawShapesButton).toBeFocused();
      await expect(mapPage.drawShapes).toHaveCount(1);
    });

    test("selects a shape from the list and edits it", async ({
      page,
      mapPage,
    }) => {
      await mapPage.goto(START);
      await drawTriangle(mapPage);
      await mapPage.drawRemove.click();
      await expect(mapPage.drawShapes).toHaveCount(0);
      await mapPage.drawUndo.click();
      await expect(mapPage.drawShapes).toHaveCount(1);
      await page.keyboard.press("Escape");
      await mapPage.drawShapesButton.click();
      await page.getByTestId("shapes-row").first().click();
      await page.keyboard.press("Escape");
      await expect(mapPage.drawToolbar).toBeVisible();
      await expect(mapPage.drawStatus).toContainText("Area 1");
      await expect(page.getByTestId("draw-selected-label")).toHaveText(
        "3 points",
      );
    });

    test("marks the selected shape's row with an edge forced colors keep @a11y", async ({
      page,
      mapPage,
    }) => {
      await page.emulateMedia({ forcedColors: "active" });
      await mapPage.goto(START);
      await drawTriangle(mapPage);
      await mapPage.drawShapesButton.click();
      const row = page.locator(
        '[data-testid="shapes-row"] [aria-current="true"]',
      );
      const edge = await row.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          width: Number.parseFloat(style.borderInlineStartWidth),
          color: style.borderInlineStartColor,
          fill: style.backgroundColor,
        };
      });
      expect(edge.width).toBeGreaterThan(0);
      expect(edge.color).not.toBe(edge.fill);
    });

    test("a link copied before the map has moved holds the view and the basemap", async ({
      page,
      mapPage,
    }) => {
      await scriptClipboard(page);
      await mapPage.goto();
      await drawTriangle(mapPage);
      await mapPage.drawShapesButton.click();
      await page.getByRole("button", { name: "Copy link with shapes" }).click();
      await expect(page.getByTestId("shapes-feedback")).toHaveText(
        "Link copied.",
      );
      const [link] = await copiedText(page);
      expect(link).toMatch(/#map=[^&]+&basemap=[a-z-]+&shapes=/);
    });

    test("shapes never reach the address, only a link the person copies", async ({
      page,
      mapPage,
    }) => {
      await scriptClipboard(page);
      await mapPage.goto(START);
      await drawTriangle(mapPage);
      await mapPage.focusMap();
      await page.keyboard.press("ArrowRight");
      await expect
        .poll(async () => (await mapPage.hashView())?.lng ?? 0)
        .toBeGreaterThan(2.3522);
      expect(await page.evaluate(() => window.location.hash)).not.toContain(
        "shapes=",
      );

      await mapPage.drawShapesButton.click();
      await page.getByRole("button", { name: "Copy link with shapes" }).click();
      await expect(page.getByTestId("shapes-feedback")).toHaveText(
        "Link copied.",
      );
      const [link] = await copiedText(page);
      expect(link).toContain("#map=");
      expect(link).toMatch(/&shapes=[A-Za-z0-9._-]+$/);
      expect(link?.length).toBeLessThan(400);
      // Still not in the address bar.
      expect(await page.evaluate(() => window.location.hash)).not.toContain(
        "shapes=",
      );

      await mapPage.goto(new URL(link ?? "").hash);
      await expect(mapPage.drawShapes).toHaveCount(1);
      await expect
        .poll(() => mapPage.announcements())
        .toContain("1 shape loaded from the link.");
    });

    test("deletes the selected shape and all shapes, and undo brings them back", async ({
      page,
      mapPage,
    }) => {
      await mapPage.goto(START);
      await drawTriangle(mapPage);
      await mapPage.drawShapesButton.click();
      await page.getByRole("button", { name: "Delete all shapes" }).click();
      await expect(page.getByTestId("shapes-empty")).toBeVisible();
      await page.keyboard.press("Escape");
      await mapPage.drawUndo.click();
      await expect(mapPage.drawShapes).toHaveCount(1);
    });
  });

  test("says there is nothing to export before a shape is finished", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto(START);
    await mapPage.startDrawing();
    await mapPage.drawShapesButton.click();
    await page.getByRole("button", { name: "Download GeoJSON" }).click();
    await expect(page.getByTestId("shapes-feedback")).toHaveText(
      "Nothing to export yet. Finish a shape first.",
    );
  });
});

test.describe("draw on touch", () => {
  test.use({ reducedMotion: "reduce" });

  test("drags a vertex with a finger and taps to add a point", async ({
    page,
    mapPage,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-chromium",
      "Touch input needs the touch project.",
    );
    await mapPage.goto(START);
    await mapPage.startDrawingAreas();
    const box = await mapPage.host.boundingBox();
    if (!box) {
      throw new Error("The map has no box.");
    }
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height * 0.35;
    for (const [x, y] of [
      [cx - 70, cy + 50],
      [cx + 70, cy + 50],
      [cx, cy - 60],
    ] as const) {
      await page.touchscreen.tap(x, y);
    }
    await expect(mapPage.drawStatus).toHaveText("Area 1, 3 points");
    await mapPage.drawPrimary.click();

    const vertex = mapPage.drawHandles.and(
      page.locator('[data-handle-id$=":v:1"]'),
    );
    const grab = await centerOf(vertex);
    // A finger lands a little off the dot, within the larger touch reach.
    const press = { x: grab.x + 14, y: grab.y + 8 };
    const client = await page.context().newCDPSession(page);
    const touch = (
      type: "touchStart" | "touchMove" | "touchEnd",
      x: number,
      y: number,
    ) =>
      client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y }],
      });
    await touch("touchStart", press.x, press.y);
    await touch("touchMove", press.x + 20, press.y - 10);
    await touch("touchMove", press.x + 50, press.y - 30);
    await touch("touchEnd", press.x + 50, press.y - 30);
    await expect
      .poll(async () => (await centerOf(vertex)).x)
      .toBeGreaterThan(grab.x + 30);
    await expect(
      mapPage.drawHandles.and(page.locator('[data-handle-kind="vertex"]')),
    ).toHaveCount(3);
  });
});
