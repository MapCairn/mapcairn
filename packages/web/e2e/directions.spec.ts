// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokenValues } from "@mapcairn/theme";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { axeViolations } from "./support/a11y";
import { GEOCODER_SEARCH_PATTERN } from "./support/network";
import { mockRoutingService, type RoutingScript } from "./support/routing";
import {
  collapseCredits,
  viewportDetails,
  waitForStableLayout,
} from "./support/states";
import { settleFrames } from "./support/timers";

/*
 * Directions: stops from the map, the map centre, a place search and the
 * dropped pin; a route and a travel-time area from the mocked routing
 * service; every failure; keyboard-only use; and one tool at a time. The
 * mocked service answers from the adapter's recorded fixtures, so the real
 * adapter and decoder run.
 */

test.use({ reducedMotion: "reduce" });

const START = "#map=11.00/48.85660/2.35220";

const VIEWPORTS = [
  { name: "bottom sheet", width: 390, height: 844 },
  { name: "side panel", width: 1280, height: 720 },
] as const;

const panel = (page: Page) => page.getByTestId("directions-panel");
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name });
const getRoute = (page: Page) => button(page, "Get route");
const addAtCentre = (page: Page) => button(page, "Add stop at map centre");

async function openDirections(mapPage: MapPage): Promise<void> {
  await mapPage.directionsButton.click();
  await expect(mapPage.sheet).toHaveAttribute("data-state", "open");
  await expect(
    mapPage.sheet.getByRole("heading", { name: "Directions", level: 2 }),
  ).toBeFocused();
}

/** Taps two places in the part of the map the sheet or the side panel leaves free. */
async function tapTwoStops(mapPage: MapPage): Promise<void> {
  const box = await mapPage.host.boundingBox();
  if (!box) {
    throw new Error("The map has no box.");
  }
  const wide = box.width > 700;
  const places = wide
    ? ([
        [0.62, 0.35],
        [0.78, 0.6],
      ] as const)
    : ([
        [0.55, 0.15],
        [0.4, 0.28],
      ] as const);
  for (const [x, y] of places) {
    await mapPage.host.click({
      position: { x: box.width * x, y: box.height * y },
    });
  }
}

async function addTwoStopsAtCentre(
  page: Page,
  mapPage: MapPage,
): Promise<void> {
  await addAtCentre(page).click();
  await mapPage.focusMap();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await addAtCentre(page).click();
}

const stopRows = (page: Page): Locator =>
  page.getByTestId("directions-stop-row");

for (const viewport of VIEWPORTS) {
  test.describe(
    `directions in the ${viewport.name}`,
    viewportDetails(viewport),
    () => {
      test.use({
        viewport: { width: viewport.width, height: viewport.height },
        fastCredits: true,
      });

      let routing: RoutingScript;

      test.beforeEach(async ({ page }) => {
        routing = await mockRoutingService(page);
      });

      test("opens a labelled panel with focus inside, and sends nothing until asked", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await expect(mapPage.directionsButton).toHaveAttribute(
          "aria-expanded",
          "false",
        );
        await openDirections(mapPage);
        await expect(panel(page)).toContainText("Tap the map to add a stop");
        await expect(getRoute(page)).toHaveAttribute("aria-disabled", "true");
        await expect(page.getByTestId("directions-note")).toContainText(
          "Only when you ask",
        );
        await addTwoStopsAtCentre(page, mapPage);
        expect(routing.requests).toEqual([]);
      });

      test("takes stops from taps on the map and finds a route", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);
        await tapTwoStops(mapPage);
        await expect(stopRows(page)).toHaveCount(2);
        await expect(page.getByTestId("directions-stop")).toHaveCount(2);
        await expect(mapPage.host).toHaveCSS("cursor", "crosshair");

        await getRoute(page).click();
        await expect(page.getByTestId("directions-figures")).toHaveText(
          /^[\d.,]+ km, \d+ h \d+ min$/,
        );
        expect(routing.requests).toHaveLength(1);
        expect(routing.requests[0]?.endpoint).toBe("route");
        expect(routing.requests[0]?.body).toMatchObject({ costing: "auto" });
        expect(routing.requests[0]?.body.locations).toHaveLength(2);
        await expect
          .poll(() => mapPage.announcements())
          .toContainEqual(expect.stringMatching(/^Route found, .+ driving$/));
      });

      test("draws the result with an element that adds no box, so its card is laid out as a child of the status block", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);
        await addTwoStopsAtCentre(page, mapPage);
        await getRoute(page).click();

        const card = page.getByTestId("directions-result");
        await expect(card).toBeVisible();
        const host = card.locator("xpath=..");
        expect(await host.evaluate((element) => element.localName)).toMatch(
          /^mapcairn-directions-result-\d+$/,
        );
        await expect(host).toHaveCSS("display", "contents");
        await expect(host.locator("xpath=..")).toHaveAttribute(
          "data-testid",
          "directions-status",
        );
      });

      test("draws the panel with an element that adds no box, so it is laid out as a child of what holds it", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);

        await expect(panel(page)).toBeVisible();
        const host = panel(page).locator("xpath=..");
        expect(await host.evaluate((element) => element.localName)).toMatch(
          /^mapcairn-directions-panel-\d+$/,
        );
        await expect(host).toHaveCSS("display", "contents");
      });

      test("draws the stops with an element that adds no box, so their group is laid out as a child of the panel", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);

        const group = page.getByRole("region", { name: "Stops" });
        await expect(group).toBeVisible();
        const host = group.locator("xpath=..");
        expect(await host.evaluate((element) => element.localName)).toMatch(
          /^mapcairn-directions-stops-\d+$/,
        );
        await expect(host).toHaveCSS("display", "contents");
        await expect(host.locator("xpath=..")).toHaveAttribute(
          "data-testid",
          "directions-panel",
        );
      });

      test("draws the place search with an element that adds no box, so its group is laid out as a child of the panel", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);

        const group = page.getByRole("region", {
          name: "Find a stop",
        });
        await expect(group).toBeVisible();
        const host = group.locator("xpath=..");
        expect(await host.evaluate((element) => element.localName)).toMatch(
          /^mapcairn-place-search-\d+$/,
        );
        await expect(host).toHaveCSS("display", "contents");
        await expect(host.locator("xpath=..")).toHaveAttribute(
          "data-testid",
          "directions-panel",
        );
      });

      test("keeps the Search button inside the field at its end, and the field wide enough to type in", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);
        await waitForStableLayout(page);

        const field = page.getByTestId("directions-search-input");
        const search = page.getByTestId("directions-search-submit");
        const fieldBox = await field.boundingBox();
        const searchBox = await search.boundingBox();
        expect(fieldBox).not.toBeNull();
        expect(searchBox).not.toBeNull();
        if (!fieldBox || !searchBox) {
          return;
        }
        expect(searchBox.y).toBeGreaterThanOrEqual(fieldBox.y - 1);
        expect(searchBox.y + searchBox.height).toBeLessThanOrEqual(
          fieldBox.y + fieldBox.height + 1,
        );
        expect(searchBox.x + searchBox.width).toBeLessThanOrEqual(
          fieldBox.x + fieldBox.width + 1,
        );
        expect(searchBox.x).toBeGreaterThan(fieldBox.x + fieldBox.width / 2);
        expect(fieldBox.width).toBeGreaterThan(160);
      });

      test("fits a route with both whole stops in the part of the map the panel leaves free", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);
        await tapTwoStops(mapPage);
        await expect(stopRows(page)).toHaveCount(2);
        await getRoute(page).click();
        await expect(page.getByTestId("directions-figures")).toBeVisible();

        const map = await mapPage.host.boundingBox();
        const sheet = await mapPage.sheet.boundingBox();
        expect(map).not.toBeNull();
        expect(sheet).not.toBeNull();
        if (!map || !sheet) {
          return;
        }
        const discRadius = 12;
        const free =
          viewport.width > 700
            ? {
                left: sheet.x + sheet.width,
                top: map.y,
                right: map.x + map.width,
                bottom: map.y + map.height,
              }
            : {
                left: map.x,
                top: map.y,
                right: map.x + map.width,
                bottom: sheet.y,
              };
        await expect
          .poll(async () => {
            const discs = page.getByTestId("directions-stop");
            const boxes = [
              await discs.nth(0).boundingBox(),
              await discs.nth(1).boundingBox(),
            ];
            return boxes.every(
              (box) =>
                box !== null &&
                box.x >= free.left + discRadius &&
                box.y >= free.top + discRadius &&
                box.x + box.width <= free.right - discRadius &&
                box.y + box.height <= free.bottom,
            );
          })
          .toBe(true);
      });

      test("brings the result into the visible part of the screen after Get route", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);
        await tapTwoStops(mapPage);
        await expect(stopRows(page)).toHaveCount(2);
        await getRoute(page).click();
        const figures = page.getByTestId("directions-figures");
        await expect(figures).toBeVisible();
        await expect
          .poll(async () => {
            const box = await figures.boundingBox();
            return box === null ? null : box.y + box.height;
          })
          .toBeLessThanOrEqual(viewport.height);
      });

      test("names the service and OpenStreetMap in the credits only while a result is on the map", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);
        await addTwoStopsAtCentre(page, mapPage);
        await mapPage.creditsButton.click();
        await expect(
          mapPage.creditsRegion.getByRole("link", { name: /Valhalla/ }),
        ).toHaveCount(0);
        await page.keyboard.press("Escape");

        await getRoute(page).click();
        await expect(page.getByTestId("directions-result")).toBeVisible();
        await mapPage.creditsButton.click();
        await expect(
          mapPage.creditsRegion.getByRole("link", { name: /Valhalla/ }),
        ).toBeVisible();
        await expect(
          mapPage.creditsRegion.getByRole("link", {
            name: "© OpenStreetMap contributors",
          }),
        ).toHaveCount(1);
      });

      test("links to Fix the map in the credits only while a result is on the map", async ({
        page,
        mapPage,
      }) => {
        const fixTheMap = mapPage.creditsRegion.getByRole("link", {
          name: "Fix the map",
        });
        await mapPage.goto(START);
        await collapseCredits(mapPage);
        await openDirections(mapPage);
        await addTwoStopsAtCentre(page, mapPage);
        await mapPage.creditsButton.click();
        await expect(
          mapPage.creditsRegion.getByRole("link", { name: "OpenMapTiles" }),
        ).toBeVisible();
        await expect(fixTheMap).toHaveCount(0);
        await page.keyboard.press("Escape");

        await getRoute(page).click();
        await expect(page.getByTestId("directions-result")).toBeVisible();
        await mapPage.creditsButton.click();
        await expect(fixTheMap).toHaveAttribute(
          "href",
          "https://www.openstreetmap.org/fixthemap",
        );
      });

      test("sends the chosen travel mode", async ({ page, mapPage }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);
        await addTwoStopsAtCentre(page, mapPage);
        await page.getByRole("radio", { name: "Walk" }).click();
        await getRoute(page).click();
        await expect(page.getByTestId("directions-result")).toBeVisible();
        expect(routing.requests[0]?.body).toMatchObject({
          costing: "pedestrian",
        });
        await page.getByRole("radio", { name: "Cycle" }).click();
        // A different mode clears a result that was found for the old one.
        await expect(page.getByTestId("directions-result")).toHaveCount(0);
        await getRoute(page).click();
        await expect(page.getByTestId("directions-result")).toBeVisible();
        expect(routing.requests[1]?.body).toMatchObject({ costing: "bicycle" });
      });

      test("shows each leg of a route through three stops", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);
        await addAtCentre(page).click();
        for (let stop = 0; stop < 2; stop += 1) {
          await mapPage.focusMap();
          await page.keyboard.press("ArrowRight");
          await page.keyboard.press("ArrowRight");
          await addAtCentre(page).click();
        }
        await expect(stopRows(page)).toHaveCount(3);
        await getRoute(page).click();
        await expect(page.getByTestId("directions-leg")).toHaveCount(2);
        await expect(page.getByTestId("directions-leg").first()).toContainText(
          "A to B:",
        );
      });

      test("adds a stop by place search, only when asked", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);
        const input = page.getByTestId("directions-search-input");
        await input.fill("Soweto");
        await expect(page.getByTestId("directions-search-results")).toHaveCount(
          0,
        );
        const request = page.waitForRequest(GEOCODER_SEARCH_PATTERN);
        await input.press("Enter");
        // The privacy policy says the query is sent, not the area on screen.
        const params = new URL((await request).url()).searchParams;
        expect(params.get("q")).toBe("Soweto");
        expect(params.get("viewbox")).toBeNull();
        await page
          .getByRole("button", { name: /^Add Soweto/ })
          .first()
          .click();
        await expect(stopRows(page)).toHaveCount(1);
        await expect(stopRows(page).first()).toContainText("Soweto");
      });

      test("offers the dropped pin as a stop", async ({ page, mapPage }) => {
        await mapPage.goto(START);
        await mapPage.focusMap();
        await page.keyboard.press("p");
        await expect(mapPage.pinCard).toBeVisible();
        await mapPage.pinClearButton.click();
        await mapPage.focusMap();
        await page.keyboard.press("p");
        await expect(mapPage.pinMarker).toHaveCount(1);
        // The pin's card takes the bar's place, so close it to reach the bar.
        await mapPage.sheetClose.click();
        await mapPage.directionsButton.click();
        await expect(mapPage.pinCard).toHaveCount(0);
        await button(page, "Add dropped pin").click();
        await expect(stopRows(page).first()).toContainText("Dropped pin");
      });

      test("reorders and removes stops, with focus kept", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);
        await addTwoStopsAtCentre(page, mapPage);
        const before = await stopRows(page).allTextContents();
        await button(page, "Move stop A down").click();
        const after = await stopRows(page).allTextContents();
        expect(after[0]?.replace(/^A/, "").replace(/^Stop A: /, "")).toContain(
          before[1]?.replace(/^B/, "").replace(/^Stop B: /, "") ?? "",
        );
        await button(page, "Remove stop B").click();
        await expect(stopRows(page)).toHaveCount(1);
        await expect(
          page.getByRole("heading", { name: "Stops" }),
        ).toBeFocused();
        await button(page, "Clear directions").click();
        await expect(stopRows(page)).toHaveCount(0);
      });

      test("shows the travel time area for the first stop, with its size", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);
        await addAtCentre(page).click();
        await button(page, "Show the area reachable in 15 min").click();
        await expect(page.getByTestId("directions-figures")).toHaveText(
          "15 min driving",
        );
        await expect(page.getByTestId("directions-area")).toHaveText(
          /[\d.,]+ (m²|ha|km²)/,
        );
        expect(routing.requests[0]?.endpoint).toBe("isochrone");
        expect(routing.requests[0]?.body).toMatchObject({
          costing: "auto",
          polygons: true,
          contours: [{ time: 15 }],
        });
        await expect(page.getByTestId("directions-area-15")).toHaveAttribute(
          "aria-pressed",
          "true",
        );
      });

      test("keeps stops and results out of the address", async ({
        page,
        mapPage,
      }) => {
        await mapPage.goto(START);
        await openDirections(mapPage);
        await addTwoStopsAtCentre(page, mapPage);
        await getRoute(page).click();
        await expect(page.getByTestId("directions-result")).toBeVisible();
        const hash = await page.evaluate(() => window.location.hash);
        expect(hash).not.toMatch(/stop|route|direction|locations/i);
      });

      test("Draw and Directions take turns, and the pin keeps the panel open", async ({
        page,
        mapPage,
      }) => {
        test.skip(
          viewport.name === "bottom sheet",
          "In the bottom sheet the open sheet takes the bar's place, so Draw cannot be pressed over Directions.",
        );
        await mapPage.goto(START);
        await openDirections(mapPage);
        await addTwoStopsAtCentre(page, mapPage);
        await mapPage.startDrawing();
        await expect(mapPage.directionsButton).toHaveAttribute(
          "aria-expanded",
          "false",
        );
        await expect(panel(page)).toHaveCount(0);
        // The stops stay on the map.
        await expect(page.getByTestId("directions-stop")).toHaveCount(2);
        await mapPage.drawPrimary.click();
        await mapPage.directionsButton.click();
        await expect(stopRows(page)).toHaveCount(2);
        await mapPage.focusMap();
        await page.keyboard.press("p");
        await expect(panel(page)).toBeVisible();
        await expect(mapPage.pinCard).toHaveCount(0);
      });
    },
  );
}

test.describe("directions failures", () => {
  let routing: RoutingScript;

  test.beforeEach(async ({ page, mapPage }) => {
    routing = await mockRoutingService(page);
    await mapPage.goto(START);
    await openDirections(mapPage);
    await addTwoStopsAtCentre(page, mapPage);
  });

  test("a busy service says so, announces it and offers Try again", async ({
    page,
    mapPage,
  }) => {
    routing.mode = "busy";
    await getRoute(page).click();
    await expect(page.getByTestId("directions-error")).toContainText(
      "Routing service busy",
    );
    await expect
      .poll(() => mapPage.announcements())
      .toContainEqual(expect.stringContaining("Routing service busy"));
    routing.mode = "ok";
    await page.getByTestId("directions-retry").click();
    await expect(page.getByTestId("directions-result")).toBeVisible();
    await expect(page.getByTestId("directions-error")).toHaveCount(0);
  });

  test("a refused sign-in says so, announces it and offers Try again", async ({
    page,
    mapPage,
  }) => {
    routing.mode = "unauthorised";
    await getRoute(page).click();
    await expect(page.getByTestId("directions-error")).toContainText(
      "Access to the routing service was refused.",
    );
    await expect
      .poll(() => mapPage.announcements())
      .toContainEqual(expect.stringContaining("was refused"));
    await expect(page.getByTestId("directions-retry")).toBeVisible();
  });

  test("an overloaded service is reported as a problem on its side", async ({
    page,
  }) => {
    routing.mode = "unavailable";
    await getRoute(page).click();
    await expect(page.getByTestId("directions-error")).toContainText(
      "Routing service had a problem. Try later.",
    );
    await expect(page.getByTestId("directions-retry")).toBeVisible();
  });

  test("a route that cannot be found says so, with no Try again", async ({
    page,
  }) => {
    routing.mode = "no-route";
    await getRoute(page).click();
    await expect(page.getByTestId("directions-error")).toContainText(
      "No route found",
    );
    await expect(page.getByTestId("directions-retry")).toHaveCount(0);
  });

  test("a failed connection says to check the connection", async ({ page }) => {
    routing.mode = "offline";
    await getRoute(page).click();
    await expect(page.getByTestId("directions-error")).toContainText(
      "Check your connection",
    );
    routing.mode = "ok";
    await page.getByTestId("directions-retry").click();
    await expect(page.getByTestId("directions-result")).toBeVisible();
  });

  test("an area that cannot be reached says so", async ({ page }) => {
    routing.mode = "no-route";
    await button(page, "Show the area reachable in 5 min").click();
    await expect(page.getByTestId("directions-error")).toContainText(
      "Nothing reachable",
    );
  });

  test("Cancel stops a request that is waiting, and the late answer is ignored", async ({
    page,
    mapPage,
  }) => {
    routing.delayMs = 1500;
    const answered = routing.answered;
    await getRoute(page).click();
    await expect(page.getByTestId("directions-loading")).toBeVisible();
    await page.getByTestId("directions-cancel").click();
    await expect(page.getByTestId("directions-loading")).toHaveCount(0);
    await expect
      .poll(() => mapPage.announcements())
      .toContainEqual("Cancelled");
    // Wait for the service's late answer to be sent, then for a frame in
    // which it could have been drawn.
    await expect.poll(() => routing.answered).toBe(answered + 1);
    await settleFrames(page);
    await expect(page.getByTestId("directions-result")).toHaveCount(0);
  });
});

test.describe("directions focus when a pressed button goes away", () => {
  let routing: RoutingScript;

  test.beforeEach(async ({ page, mapPage }) => {
    routing = await mockRoutingService(page);
    await mapPage.goto(START);
    await openDirections(mapPage);
    await addTwoStopsAtCentre(page, mapPage);
  });

  test("Cancel hands focus to Get route", async ({ page }) => {
    routing.delayMs = 1500;
    await getRoute(page).click();
    await expect(page.getByTestId("directions-loading")).toBeVisible();
    await page.getByTestId("directions-cancel").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("directions-cancel")).toHaveCount(0);
    await expect(getRoute(page)).toBeFocused();
  });

  test("Try again hands focus to Get route", async ({ page }) => {
    routing.mode = "busy";
    await getRoute(page).click();
    await expect(page.getByTestId("directions-retry")).toBeVisible();
    routing.mode = "ok";
    await page.getByTestId("directions-retry").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("directions-result")).toBeVisible();
    await expect(page.getByTestId("directions-retry")).toHaveCount(0);
    await expect(getRoute(page)).toBeFocused();
  });

  test("Cancel and Try again hand focus to the area button for an area request", async ({
    page,
  }) => {
    const area = page.getByTestId("directions-area-10");
    routing.delayMs = 1500;
    await area.click();
    await expect(page.getByTestId("directions-loading")).toBeVisible();
    await page.getByTestId("directions-cancel").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("directions-cancel")).toHaveCount(0);
    await expect(area).toBeFocused();

    routing.delayMs = 0;
    routing.mode = "busy";
    await area.click();
    await expect(page.getByTestId("directions-retry")).toBeVisible();
    routing.mode = "ok";
    await page.getByTestId("directions-retry").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("directions-retry")).toHaveCount(0);
    await expect(area).toBeFocused();
  });

  test("Clear directions hands focus to the Stops heading", async ({
    page,
  }) => {
    await getRoute(page).click();
    await expect(page.getByTestId("directions-result")).toBeVisible();
    await page.getByTestId("directions-clear").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("directions-clear")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Stops" })).toBeFocused();
  });
});

test.describe("directions by keyboard", () => {
  test("every step works without a pointer", async ({ page, mapPage }) => {
    const routing = await mockRoutingService(page);
    await mapPage.goto(START);
    await mapPage.directionsButton.focus();
    await page.keyboard.press("Enter");
    await expect(
      mapPage.sheet.getByRole("heading", { name: "Directions", level: 2 }),
    ).toBeFocused();

    await addAtCentre(page).focus();
    await page.keyboard.press("Enter");
    await mapPage.focusMap();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await addAtCentre(page).focus();
    await page.keyboard.press("Enter");
    await expect(stopRows(page)).toHaveCount(2);

    await page.getByRole("radio", { name: "Walk" }).focus();
    await page.keyboard.press("Space");
    await getRoute(page).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("directions-result")).toBeVisible();
    expect(routing.requests[0]?.body).toMatchObject({ costing: "pedestrian" });

    await button(page, "Move stop B up").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("directions-result")).toHaveCount(0);
    await button(page, "Clear directions").focus();
    await page.keyboard.press("Enter");
    await expect(stopRows(page)).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(mapPage.sheet).toHaveAttribute("data-state", "closed");
    await expect(mapPage.directionsButton).toBeFocused();
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const viewport of VIEWPORTS) {
    test(`has no axe violation with a route shown, in ${colorScheme} at ${viewport.width}x${viewport.height} @a11y`, async ({
      page,
      mapPage,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await mockRoutingService(page);
      await page.emulateMedia({ colorScheme });
      await mapPage.goto(START);
      await openDirections(mapPage);
      await addTwoStopsAtCentre(page, mapPage);
      await getRoute(page).click();
      await expect(page.getByTestId("directions-result")).toBeVisible();
      await waitForStableLayout(page);
      expect(await axeViolations(page)).toEqual([]);
    });
  }
}

/*
 * A placeholder that does not fit its field ends in an ellipsis and loses its
 * meaning, and a longer translation makes that worse. The place search is
 * measured with its real placeholder and with one 40 percent longer,
 * as a translation often is. The field's accessible name is the full text
 * whatever the placeholder shows.
 */
const EXPANSION_FACTOR = 1.4;

/** By how many pixels `text`, drawn as the field draws its placeholder, overflows the field. */
function placeholderOverflow(field: Locator, text: string): Promise<number> {
  return field.evaluate((element, placeholder) => {
    const input = element as HTMLInputElement;
    input.placeholder = placeholder;
    const style = getComputedStyle(input);
    const context = document.createElement("canvas").getContext("2d");
    if (!context) {
      throw new Error("No canvas context to measure the placeholder.");
    }
    context.font = style.font;
    const room =
      input.clientWidth -
      Number.parseFloat(style.paddingInlineStart) -
      Number.parseFloat(style.paddingInlineEnd);
    return context.measureText(placeholder).width - room;
  }, text);
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 844, height: 390 },
  { width: 1280, height: 720 },
] as const) {
  test(
    `the place search's placeholder fits at ${viewport.width}x${viewport.height}`,
    viewportDetails(viewport),
    async ({ page, mapPage, messages }) => {
      await mockRoutingService(page);
      await page.setViewportSize(viewport);
      await mapPage.goto(START);
      await openDirections(mapPage);
      const field = page.getByTestId("directions-search-input");
      await field.scrollIntoViewIfNeeded();
      const text = messages["tools.directions.searchPlaceholder"];
      const longer = text
        .repeat(Math.ceil(EXPANSION_FACTOR))
        .slice(0, Math.ceil(text.length * EXPANSION_FACTOR));
      expect(await placeholderOverflow(field, text)).toBeLessThanOrEqual(1);
      expect(await placeholderOverflow(field, longer)).toBeLessThanOrEqual(1);
    },
  );
}

test(
  "the place search keeps its button clear of the typed text at 320x568 and 200% text",
  viewportDetails({ width: 320, height: 568 }),
  async ({ page, mapPage }) => {
    await mockRoutingService(page);
    await page.setViewportSize({ width: 320, height: 568 });
    await mapPage.goto(START);
    await openDirections(mapPage);
    await page.evaluate(() =>
      document.documentElement.style.setProperty("font-size", "200%"),
    );
    await waitForStableLayout(page);
    const field = page.getByTestId("directions-search-input");
    const submit = page.getByTestId("directions-search-submit");
    await field.scrollIntoViewIfNeeded();
    const reserved = await field.evaluate((element) => {
      const style = getComputedStyle(element);
      return Number.parseFloat(style.paddingInlineEnd);
    });
    const fieldBox = await field.boundingBox();
    const submitBox = await submit.boundingBox();
    if (!fieldBox || !submitBox) {
      throw new Error("A box is missing.");
    }
    // The text area ends where the button begins, so a query never runs under it.
    expect(fieldBox.x + fieldBox.width - reserved).toBeLessThanOrEqual(
      submitBox.x + 1,
    );
    expect(submitBox.x).toBeGreaterThanOrEqual(fieldBox.x);
  },
);

test.describe("directions stops under forced colours", () => {
  test.use({ colorScheme: "light" });

  test("keep the route's fixed blue and casing, so the stops match the line @a11y", async ({
    page,
    mapPage,
  }) => {
    await mockRoutingService(page);
    await page.emulateMedia({ forcedColors: "active" });
    await mapPage.goto(START);
    await openDirections(mapPage);
    await tapTwoStops(mapPage);
    const stop = page.getByTestId("directions-stop").first();
    const paint = await stop.evaluate((element) => {
      const disc = getComputedStyle(element.querySelector("circle") as Element);
      const letter = getComputedStyle(element.querySelector("text") as Element);
      return { disc: disc.fill, edge: disc.stroke, letter: letter.fill };
    });
    const { mapRoute, mapRouteCasing } = tokenValues.themeValues.light.colour;
    expect(paint).toEqual({
      disc: mapRoute,
      edge: mapRouteCasing,
      letter: mapRouteCasing,
    });
  });
});
