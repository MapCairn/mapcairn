// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Page } from "@playwright/test";
import { CHROME_GAP_PX } from "../../map/src/chrome/chromeSpacing";
import { endStackMinHeightForZoom } from "../../map/src/chrome/EndStack/endStackHeight";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { IDENTIFY_FLOOD, mockIdentifyData } from "./support/kindLayers";
import { mockLayerProviders } from "./support/layers";
import { inspectChromeLayout } from "./support/layout";
import {
  scriptLayers,
  scriptSearch,
  seedStoredSettings,
} from "./support/services";
import {
  advanceTourTo,
  CHROME_STATES,
  collapseCredits,
  enterState,
  leaveState,
  MATRIX_VIEWPORTS,
  TOUR_STATES,
  type TourState,
  viewportDetails,
  waitForStableLayout,
} from "./support/states";
import { IDENTIFY_FEEDBACK_MS, TIMER_SLACK_MS } from "./support/timers";

// Reduced motion so the sheet and the slots land at once; the layout itself
// is the same with motion on.
test.use({ reducedMotion: "reduce", fastCredits: true });

// Each test walks every chrome state in two themes on one page, so it gets more time.
test.setTimeout(120_000);

/**
 * Checks the end stack at rest with "Show zoom buttons" switched on, the
 * stack at its tallest (every button, the zoom group, no compass).
 *
 * The stack's content height must be what `endStackMinHeightForZoom` says,
 * plus the stack's own padding, so the number the app decides with is the one
 * the browser lays out. Then either everything fits and both zoom buttons are
 * on screen and not covered, or the stack scrolls (DESIGN.md, "Layout and
 * slots"): both zoom buttons are then on screen or scrolled away inside it,
 * and scrolling to the end brings both of them and the Settings button fully
 * into the stack's visible box.
 */
async function checkEndStackAtRest(
  mapPage: MapPage,
  report: Awaited<ReturnType<typeof inspectChromeLayout>>,
  context: string,
): Promise<void> {
  const stack = mapPage.page.getByTestId("end-stack");
  const measured = await stack.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
      padding:
        Number.parseFloat(style.paddingTop) +
        Number.parseFloat(style.paddingBottom),
    };
  });
  const contentHeight = measured.scrollHeight - measured.padding;
  expect(
    Math.abs(contentHeight - endStackMinHeightForZoom(false, true, true)),
    `content ${contentHeight}px against endStackMinHeightForZoom`,
  ).toBeLessThanOrEqual(1);

  expect(
    report.zoomButtonsChecked + report.zoomButtonsScrolledAway,
    context,
  ).toBe(2);
  if (measured.scrollHeight <= measured.clientHeight + 1) {
    expect(report.zoomButtonsChecked, context).toBe(2);
    return;
  }

  await stack.evaluate((element) => {
    element.scrollTo({ top: element.scrollHeight });
  });
  const stackBox = await stack.boundingBox();
  if (!stackBox) {
    throw new Error("The end stack has no box.");
  }
  for (const button of [
    mapPage.zoomInButton,
    mapPage.zoomOutButton,
    mapPage.settingsButton,
  ]) {
    const box = await button.boundingBox();
    if (!box) {
      throw new Error("A control has no box after scrolling the end stack.");
    }
    expect(
      box.y,
      "top of a control in the scrolled stack",
    ).toBeGreaterThanOrEqual(stackBox.y - 1);
    expect(
      box.y + box.height,
      "bottom of a control in the scrolled stack",
    ).toBeLessThanOrEqual(stackBox.y + stackBox.height + 1);
  }
  await stack.evaluate((element) => {
    element.scrollTo({ top: 0 });
  });
}

/**
 * Walks every chrome state and checks the layout in each one. With
 * `zoomForcedOn`, the end stack is checked at rest (see
 * {@link checkEndStackAtRest}) and, in every state, the zoom group is either
 * on screen or scrolled inside the end stack, never gone.
 */
async function walkStates(
  mapPage: MapPage,
  label: string,
  zoomForcedOn: boolean,
): Promise<void> {
  for (const state of CHROME_STATES) {
    await test.step(`${label}, ${state}`, async () => {
      await enterState(mapPage, state);
      await waitForStableLayout(mapPage.page);
      const report = await inspectChromeLayout(mapPage.page);
      const context = JSON.stringify(report.boxes);
      expect(report.overlaps, context).toEqual([]);
      expect(report.outside, context).toEqual([]);
      expect(report.obscured, context).toEqual([]);
      if (zoomForcedOn) {
        await expect(mapPage.zoomControls).toBeAttached();
        if (state === "rest") {
          await checkEndStackAtRest(mapPage, report, context);
        } else {
          expect(
            report.zoomButtonsChecked + report.zoomButtonsScrolledAway,
            context,
          ).toBe(2);
        }
      }
      await leaveState(mapPage, state);
    });
  }
}

/*
 * The credits popover must be usable on every screen, the short landscape
 * phone above all, where the end stack leaves little room above the button:
 * every credit link is shown in full, nothing scrolls, and the open popover
 * still collides with nothing. With the zoom buttons switched on, the end
 * stack is at its tallest.
 */
for (const viewport of MATRIX_VIEWPORTS) {
  test(
    `the credits show every link without scrolling at ${viewport.width}x${viewport.height}`,
    viewportDetails(viewport),
    async ({ page, mapPage }) => {
      await page.setViewportSize(viewport);
      for (const zoomButtons of ["default", "on"] as const) {
        await test.step(`zoom buttons ${zoomButtons}`, async () => {
          if (zoomButtons === "on") {
            await page.addInitScript(() => {
              localStorage.setItem("mapcairn:zoomButtons", "true");
            });
          }
          await mapPage.goto();
          await collapseCredits(mapPage);
          await mapPage.creditsButton.click();
          await expect(mapPage.creditsRegion).toBeVisible();
          await waitForStableLayout(page);
          const fit = await mapPage.creditsRegion.evaluate((region) => {
            const box = region.getBoundingClientRect();
            const links = [...region.querySelectorAll("a[href]")];
            return {
              scrolls: region.scrollHeight > region.clientHeight + 1,
              links: links.length,
              clipped: links
                .filter((link) => {
                  const own = link.getBoundingClientRect();
                  return (
                    own.top < box.top - 0.5 ||
                    own.bottom > box.bottom + 0.5 ||
                    own.left < box.left - 0.5 ||
                    own.right > box.right + 0.5
                  );
                })
                .map((link) => link.textContent),
            };
          });
          expect(fit.links).toBeGreaterThan(0);
          expect(fit.clipped).toEqual([]);
          expect(fit.scrolls).toBe(false);
          const report = await inspectChromeLayout(page);
          const context = JSON.stringify(report.boxes);
          expect(report.overlaps, context).toEqual([]);
          expect(report.outside, context).toEqual([]);
          expect(report.obscured, context).toEqual([]);
        });
      }
    },
  );
}

/*
 * The credits popover with the draw toolbar at its half-screen cap and large
 * text on the small phone (#319): it must not overlap anything, and where it
 * rises under the search pill or the end stack it stops a gap below them
 * (DESIGN.md, "Layout and slots").
 */
test("credits stay a gap clear of search and the capped draw toolbar with 150 percent text on a small phone", async ({
  page,
  mapPage,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await mockLayerProviders(page);
  await mapPage.goto(KEYED_LAYERS);
  await collapseCredits(mapPage);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "150%";
  });
  await mapPage.startDrawing();
  await mapPage.drawAddPoint.click();
  await mapPage.focusMap();
  await page.keyboard.press("ArrowRight");
  await mapPage.drawAddPoint.click();
  await mapPage.creditsButton.click();
  await expect(mapPage.creditsRegion).toBeVisible();
  await waitForStableLayout(page);

  const report = await inspectChromeLayout(page);
  const context = JSON.stringify(report.boxes);
  expect(report.overlaps, context).toEqual([]);
  expect(report.outside, context).toEqual([]);
  expect(report.obscured, context).toEqual([]);

  const popover = await mapPage.creditsRegion.boundingBox();
  if (!popover) {
    throw new Error("The credits popover has no box.");
  }
  for (const slot of ["top-start", "end-stack"]) {
    const above = await page.locator(`[data-chrome="${slot}"]`).boundingBox();
    if (
      above &&
      above.x < popover.x + popover.width &&
      popover.x < above.x + above.width
    ) {
      expect(
        popover.y - (above.y + above.height),
        `space between ${slot} and the credits`,
      ).toBeGreaterThanOrEqual(CHROME_GAP_PX - 0.5);
    }
  }
});

/*
 * The layout collision test (DESIGN.md, "Layout and slots"). For every
 * viewport, theme and chrome state, no two floating elements overlap,
 * none leaves the viewport (apart from the bottom sheet's documented
 * translation below the fold) and every control, the zoom buttons above all,
 * is the element under its own centre, so the credits never cover them.
 *
 * Each run also repeats the states with "Show zoom buttons" switched on,
 * because an explicit "on" never yields to a short screen: that is when the
 * end stack is tallest and most likely to collide, on touch devices too.
 */
for (const viewport of MATRIX_VIEWPORTS) {
  test(
    `chrome never collides at ${viewport.width}x${viewport.height}`,
    viewportDetails(viewport),
    async ({ page, mapPage }) => {
      await page.setViewportSize(viewport);
      await scriptSearch(page);
      await mapPage.goto();

      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await expect(page.locator("html")).toHaveAttribute(
          "data-theme",
          colorScheme,
        );
        await walkStates(mapPage, colorScheme, false);
      }

      await page.evaluate(() =>
        localStorage.setItem("mapcairn:zoomButtons", "true"),
      );
      await page.reload();
      await mapPage.waitForMap();
      await walkStates(mapPage, "zoom buttons on", true);
    },
  );
}

/**
 * How the tour card should be on screen in a state, for {@link expectTourLayout}:
 *
 * - `shown`: visible, its slot neither crowded nor inert, and the layout clear.
 * - `crowded`: gone because the bottom row, lifted above the sheet or a
 *   toolbar, has come up to it (`data-crowded`): its slot is inert and hidden.
 * - `covered`: gone because the sheet is at full and modal. Everything else is
 *   behind the sheet then, so only the card is checked.
 * - `as it fits`: `shown` or `crowded`, whichever the page says, and then the
 *   same checks, so a card that claims to be crowded must really be gone and
 *   one that claims to fit must really be clear.
 */
type TourPresence = "shown" | "crowded" | "covered" | "as it fits";

/** What the tour card does while the bottom sheet is open at each of its two lower detents. */
interface PresenceBesideSheet {
  readonly half: TourPresence;
  readonly peek: TourPresence;
}

/**
 * Where the tour card sits beside an open bottom sheet. On a 320 by 568 screen
 * the card (277 px tall for the welcome card, 203 to 269 px for the others)
 * needs 12 px clear of the scale bar, which rides above the sheet: that leaves
 * 154 px under the search pill at half, so every card gives way, and 274 px at
 * peek, so only the welcome card does. Everywhere else it fits.
 */
function presenceBesideSheet(
  viewport: { readonly width: number; readonly height: number },
  state: TourState,
): PresenceBesideSheet {
  const smallPhone = viewport.width === 320 && viewport.height === 568;
  if (!smallPhone) {
    return { half: "shown", peek: "shown" };
  }
  return { half: "crowded", peek: state === "welcome" ? "crowded" : "shown" };
}

/**
 * The credits popover sits above the tour card on the popover layer and, on a
 * short landscape phone, rises beside the end stack into the card's cell (see
 * the tour row of the slot table in DESIGN.md). That overlap is accepted, so
 * a report that names only the card and the popover does not count against it.
 */
function withoutCreditsOverCard<
  T extends {
    readonly overlaps: readonly string[];
    readonly obscured: readonly string[];
  },
>(report: T): T {
  return {
    ...report,
    overlaps: report.overlaps.filter(
      (overlap) =>
        !(overlap.includes("tour") && overlap.includes("attribution-popover")),
    ),
    obscured: report.obscured.filter(
      (entry) => !entry.endsWith("is covered by attribution-popover"),
    ),
  };
}

/**
 * Checks the floating elements in the state the page is in now: nothing
 * overlaps, nothing leaves the viewport, no control is covered, and the tour
 * card is on screen as `presence` says. `creditsOpen` allows the accepted
 * overlap of the credits popover over the card (see
 * {@link withoutCreditsOverCard}).
 */
async function expectTourLayout(
  mapPage: MapPage,
  context: string,
  presence: TourPresence,
  creditsOpen = false,
): Promise<void> {
  const page = mapPage.page;
  const slot = page.locator('[data-chrome="tour"]');
  const card = page.getByTestId("tour-card");
  await waitForStableLayout(page);
  let expected = presence;
  if (expected === "as it fits") {
    expected =
      (await slot.getAttribute("data-crowded")) === "true"
        ? "crowded"
        : "shown";
  }
  // Wait for the card to settle first: it fades, and hides after the fade.
  if (expected === "shown") {
    await expect(card, context).toBeVisible();
  } else {
    await expect(card, context).toBeHidden();
  }
  const found = await inspectChromeLayout(page);
  const report = creditsOpen ? withoutCreditsOverCard(found) : found;
  const details = `${context}: ${JSON.stringify(report.boxes)}`;
  const tourShown = report.boxes.some((box) => box.name === "tour");

  if (expected === "shown") {
    await expect(slot, details).toHaveAttribute("data-crowded", "false");
    await expect(slot, details).not.toHaveAttribute("inert", /.*/);
    expect(tourShown, details).toBe(true);
  } else {
    await expect(slot, details).toHaveAttribute("inert", /.*/);
    expect(tourShown, details).toBe(false);
  }
  if (expected === "crowded") {
    await expect(slot, details).toHaveAttribute("data-crowded", "true");
  }
  if (expected === "covered") {
    return;
  }
  expect(report.overlaps, details).toEqual([]);
  expect(report.outside, details).toEqual([]);
  expect(report.obscured, details).toEqual([]);
}

/**
 * Walks the sheet conditions under the tour card that is showing: no sheet,
 * Map options, Settings and, where the sheet is a bottom sheet, the full
 * detent (the card hides, because the sheet is modal and covers the map), the
 * peek detent and the half detent. The side panel has no detents, so those
 * three are left out. After each close the card is back and clear.
 *
 * @param beside - How the card should be beside the open bottom sheet.
 */
async function walkSheetConditions(
  mapPage: MapPage,
  label: string,
  beside: PresenceBesideSheet,
): Promise<void> {
  await expectTourLayout(mapPage, `${label}, no sheet`, "shown");

  for (const open of [
    () => mapPage.openMapOptions(),
    () => mapPage.openSettings(),
  ]) {
    await open();
    const isSheet = (await mapPage.detent()) !== null;
    await expectTourLayout(
      mapPage,
      `${label}, sheet open`,
      isSheet ? beside.half : "shown",
    );
    await mapPage.sheetClose.click();
    await expect(mapPage.sheet).toHaveAttribute("data-state", "closed");
    await expectTourLayout(mapPage, `${label}, sheet closed`, "shown");
  }

  await mapPage.openMapOptions();
  if ((await mapPage.detent()) !== null) {
    await mapPage.sheetHandle.focus();
    await mapPage.page.keyboard.press("Enter");
    await expect(mapPage.sheet).toHaveAttribute("data-detent", "full");
    await expectTourLayout(mapPage, `${label}, sheet at full`, "covered");
    await mapPage.page.keyboard.press("Enter");
    await expect(mapPage.sheet).toHaveAttribute("data-detent", "peek");
    await expectTourLayout(mapPage, `${label}, sheet at peek`, beside.peek);
    await mapPage.page.keyboard.press(" ");
    await expect(mapPage.sheet).toHaveAttribute("data-detent", "half");
    await expectTourLayout(mapPage, `${label}, sheet at half`, beside.half);
  }
  await mapPage.sheetClose.click();
  await expect(mapPage.sheet).toHaveAttribute("data-state", "closed");
  await expectTourLayout(mapPage, `${label}, sheet closed again`, "shown");
}

/** Starts a new first visit in `colorScheme` and waits for the welcome card with the credits collapsed. */
async function startFirstVisit(
  mapPage: MapPage,
  colorScheme: "light" | "dark",
): Promise<void> {
  const page = mapPage.page;
  await page.emulateMedia({ colorScheme });
  // The walk before stored that the tour was answered.
  await page.addInitScript(() => {
    localStorage.removeItem("mapcairn:tourSeen");
  });
  await mapPage.goto();
  await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
  await expect(page.getByTestId("tour-card")).toBeVisible();
  await collapseCredits(mapPage);
}

/*
 * The first-visit tour card in the layout collision test. For every viewport
 * and theme, each card (the welcome card, the three steps and the ending)
 * shares the screen with no other floating element, in the sheet and the side
 * panel layouts and with the sheet closed, open on Map options or Settings,
 * and at each detent. The credits' own first showing is collapsed first; their
 * accepted overlap with the card is described in DESIGN.md (the tour row of
 * the slot table) and covered by the chrome-state walk below.
 */
test.describe("tour card", () => {
  test.use({ firstVisit: true });

  for (const viewport of MATRIX_VIEWPORTS) {
    test(
      `the tour card never collides at ${viewport.width}x${viewport.height}`,
      viewportDetails(viewport),
      async ({ page, mapPage }) => {
        await page.setViewportSize(viewport);
        const card = page.getByTestId("tour-card");

        for (const colorScheme of ["light", "dark"] as const) {
          await startFirstVisit(mapPage, colorScheme);
          for (const state of TOUR_STATES) {
            await test.step(`${colorScheme}, ${state}`, async () => {
              await advanceTourTo(mapPage, state);
              await walkSheetConditions(
                mapPage,
                `${colorScheme}, ${state}`,
                presenceBesideSheet(viewport, state),
              );
            });
          }
          await card
            .getByRole("button", { name: mapPage.messages["tools.tour.close"] })
            .click();
          await expect(card).toHaveCount(0);
        }
      },
    );
  }

  /*
   * The card in every chrome state (the measure and draw toolbars, a pin
   * card, an open search, the credits and the rest). At 390 by 844 there is
   * room for it in all of them. On a small phone and a short landscape one
   * the bottom row comes up to it in some states, and it must then be gone
   * and inert, not left under the toolbar.
   */
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ] as const) {
    test(`the tour card stays clear in every chrome state at ${viewport.width}x${viewport.height}`, async ({
      page,
      mapPage,
    }) => {
      test.setTimeout(240_000);
      await page.setViewportSize(viewport);
      await scriptSearch(page);
      await startFirstVisit(mapPage, "light");
      const roomy = viewport.height >= 800;

      for (const state of TOUR_STATES) {
        await advanceTourTo(mapPage, state);
        for (const chromeState of CHROME_STATES) {
          // Focusing the search field is what step 3 asks for, so it moves the tour on.
          if (state === "step 3" && chromeState === "search open") {
            continue;
          }
          await test.step(`${state}, ${chromeState}`, async () => {
            await enterState(mapPage, chromeState);
            await expectTourLayout(
              mapPage,
              `${state}, ${chromeState}`,
              roomy || chromeState === "rest" ? "shown" : "as it fits",
              chromeState === "attribution open",
            );
            await leaveState(mapPage, chromeState);
          });
        }
      }
    });
  }
});

/**
 * The sizes the map key's placement and the bottom row are checked at: every
 * size of the chrome matrix (phones in both orientations, a tablet and two
 * desktops) and the three more they are also looked at (a small phone, a
 * larger tablet and a smaller desktop).
 */
const MAP_KEY_VIEWPORTS = [
  ...MATRIX_VIEWPORTS,
  { width: 360, height: 640 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
] as const;

/** Six layers on that have a key: the tallest key the reference site can show. */
const KEYED_LAYERS =
  "#layers=earthquakes,volcano-alerts,fire-alerts,drought-alerts,flood-alerts,cyclones";

/**
 * Brings the map key to open or minimised from the state it starts in, which
 * is minimised on a phone and open on a larger screen.
 */
async function setMapKey(
  mapPage: MapPage,
  state: "open" | "minimised",
): Promise<void> {
  const expanded = state === "open";
  if (
    (await mapPage.mapKeyToggle.getAttribute("aria-expanded")) !== `${expanded}`
  ) {
    await mapPage.mapKeyToggle.click();
  }
  await expect(mapPage.mapKeyToggle).toHaveAttribute(
    "aria-expanded",
    `${expanded}`,
  );
}

/*
 * The map key in the layout collision test (DESIGN.md, "Layout and slots").
 * With layers on, open and minimised, it shares the screen with no other
 * floating element in any chrome state, and stays inside the viewport. It
 * is either shown and clear, or it has given way (`data-crowded`, the
 * credits are open, or the sheet or side panel is open) and is hidden and
 * inert, never left under another element.
 */
for (const viewport of MAP_KEY_VIEWPORTS) {
  test(
    `the map key never collides at ${viewport.width}x${viewport.height}`,
    viewportDetails(viewport),
    async ({ page, mapPage }) => {
      test.setTimeout(240_000);
      await mockLayerProviders(page);
      await page.setViewportSize(viewport);
      await scriptSearch(page);
      await mapPage.goto(KEYED_LAYERS);

      for (const keyState of ["open", "minimised"] as const) {
        await collapseCredits(mapPage);
        await setMapKey(mapPage, keyState);
        for (const state of CHROME_STATES) {
          await test.step(`${keyState}, ${state}`, async () => {
            await enterState(mapPage, state);
            await waitForStableLayout(mapPage.page);
            const report = await inspectChromeLayout(mapPage.page);
            const context = `${keyState}, ${state}: ${JSON.stringify(report.boxes)}`;
            expect(report.overlaps, context).toEqual([]);
            expect(report.outside, context).toEqual([]);
            expect(report.obscured, context).toEqual([]);

            const crowded =
              (await mapPage.mapKeySlot.getAttribute("data-crowded")) ===
              "true";
            const shown = report.boxes.some((box) => box.name === "map-key");
            const panelOpen =
              (await mapPage.sheet.getAttribute("data-state")) === "open";
            if (state === "attribution open" || crowded || panelOpen) {
              expect(shown, context).toBe(false);
              await expect(mapPage.mapKey, context).toBeHidden();
            } else {
              expect(shown, context).toBe(true);
              await expect(mapPage.mapKey, context).toBeVisible();
            }
            await leaveState(mapPage, state);
          });
        }
      }
    },
  );
}

/**
 * The view the bottom row's worst case is looked at in: a negative latitude
 * and a three-digit negative longitude, so the cursor coordinates are as long
 * as they get ("-33.92000, -118.42000").
 */
const WIDEST_COORDINATES_VIEW = "#map=11/-33.92/-118.42";

/** The cursor coordinates at {@link WIDEST_COORDINATES_VIEW}, at their longest. */
const WIDEST_COORDINATES_TEXT = "-33.92000, -118.42000";

/** What the cursor coordinates look like once the pointer is over the map. */
const COORDINATES_PATTERN = /-?\d+\.\d{5}, -?\d+\.\d{5}/;

/** How far the pointer travels onto the free map point, so the map sees it move. */
const STEP_BEFORE_HOVER_PX = 10;

/** The map a resting point wants on every side of it, when there is room. */
const REST_MARGIN_PX = 20;

/**
 * The least map a resting point may have on every side, the fallback when no
 * point has {@link REST_MARGIN_PX}. It is also the pitch of the points tried,
 * and equal to the pointer's step, so the step before the hover is on the map.
 */
const CHANNEL_MARGIN_PX = STEP_BEFORE_HOVER_PX;

/** How long one trip of the pointer onto the map gets to show the coordinates. */
const HOVER_TRIP_MS = 1_000;

/** How long {@link hoverFreeMap} keeps sending the pointer before it gives up. */
const HOVER_TIMEOUT_MS = 10_000;

/** Frames the coordinates are watched for under a resting pointer: about a second. */
const RESTING_FRAMES = 60;

/** Small moves made while resting, as a hand on a mouse makes them. */
const RESTING_NUDGES = 6;

test("cursor coordinates stay shown under a pointer resting where the readout grows", async ({
  page,
  mapPage,
  isMobile,
}) => {
  test.skip(isMobile, "The cursor coordinates need a fine pointer.");
  await page.setViewportSize({ width: 320, height: 568 });
  await mapPage.goto(WIDEST_COORDINATES_VIEW);
  await collapseCredits(mapPage);
  const readout = page.getByTestId("map-readout");
  const short = await readout.boundingBox();
  // Grow the readout with the pointer well clear of it, to measure its
  // grown footprint.
  const map = await mapPage.mapSize();
  await page.mouse.move(map.width / 2, map.height / 3);
  await page.mouse.move(map.width / 2 + 1, map.height / 3 + 1);
  await expect(readout).toContainText(COORDINATES_PATTERN);
  const grown = await readout.boundingBox();
  if (!(short && grown)) {
    throw new Error("The readout has no box.");
  }
  // A point the grown readout covers and the short one leaves to the map.
  const point = {
    x: Math.floor(grown.x + grown.width) - REST_MARGIN_PX / 2,
    y: Math.floor(grown.y + grown.height) - REST_MARGIN_PX / 2,
  };
  expect(point.x).toBeGreaterThan(short.x + short.width);

  await page.mouse.move(
    point.x - STEP_BEFORE_HOVER_PX,
    point.y - map.height / 4,
  );
  await page.mouse.move(point.x, point.y, { steps: 3 });
  const blanks: number[] = [];
  for (let nudge = 0; nudge < RESTING_NUDGES; nudge += 1) {
    await page.mouse.move(point.x + (nudge % 2), point.y);
    blanks.push(
      ...(await page.evaluate(async (frames) => {
        const element = document.querySelector('[data-testid="map-readout"]');
        const empty: number[] = [];
        for (let frame = 0; frame < frames; frame += 1) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          if (!/-?\d+\.\d{5}, -?\d+\.\d{5}/.test(element?.textContent ?? "")) {
            empty.push(frame);
          }
        }
        return empty;
      }, RESTING_FRAMES / RESTING_NUDGES)),
    );
  }
  expect(blanks, "frames without coordinates").toEqual([]);
});

test("the cursor coordinates can be selected with the pointer that showed them", async ({
  page,
  mapPage,
  isMobile,
}) => {
  test.skip(isMobile, "The cursor coordinates need a fine pointer.");
  await page.setViewportSize({ width: 1280, height: 720 });
  await mapPage.goto(WIDEST_COORDINATES_VIEW);
  await collapseCredits(mapPage);
  const map = await mapPage.mapSize();
  await page.mouse.move(map.width / 2, map.height / 2);
  await page.mouse.move(map.width / 2 + 1, map.height / 2 + 1);
  const coordinates = page
    .locator('[data-chrome="cursor-coordinates"] span')
    .first();
  await expect(coordinates).toHaveText(COORDINATES_PATTERN);
  const box = await coordinates.boundingBox();
  if (!box) {
    throw new Error("The coordinates have no box.");
  }
  const y = box.y + box.height / 2;
  // From the map straight onto the text, then across it.
  await page.mouse.move(box.x + 1, y, { steps: 5 });
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 1, y, { steps: 5 });
  await page.mouse.up();
  const selected = await page.evaluate(async () => {
    for (let frame = 0; frame < 30; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return window.getSelection()?.toString() ?? "";
  });
  expect(selected).toMatch(/-?\d+\.\d{4}/);
  await expect(coordinates).toHaveText(COORDINATES_PATTERN);
});

/**
 * Finds a part of the map canvas that nothing covers, with map on every side
 * of it (a gap between two surfaces is too narrow to rest on): the one nearest
 * the middle of the screen and 30% of the way down. That is above the bottom
 * row, whose credits popover rises over the pointer when the coordinates make
 * the readout taller; a pointer under it would leave the map and clear the
 * coordinates. Returns null when no point is both free and outside the
 * readout's grown footprint.
 *
 * "Map on every side" first means one resting-point neighbourhood
 * ({@link REST_MARGIN_PX}) of map around the point. Only when no point has that
 * much room does it accept {@link CHANNEL_MARGIN_PX}, so a narrow channel
 * counts as a fallback. At 320 px in Afrikaans the open map key is wide enough
 * that the only wider gaps are in the bottom row, so the channel beside the key
 * is the one free place, and a test that needs it rests the pointer 10 px from
 * a control.
 *
 * A point where the readout grows to hold the widest coordinates is left out.
 * The readout is only as wide as the scale bar until the pointer is on the map,
 * and a pointer resting where the coordinates then appear is under them, which
 * takes it off the map and clears them again, so the readout flickers between
 * the scale and the position and the test reads whichever it caught. The grown
 * width is the coordinates' text plus what is already there: where the zoom is
 * shown (the panel layout) that is the real cursor coordinates element, whose
 * font, padding and zoom gap are read from it; otherwise it is the scale bar's
 * padding and font, which is bolder than the coordinates' and so errs wide. The
 * readout gets room to grow upward by its own height.
 */
async function findFreeMapPoint(
  page: Page,
): Promise<{ x: number; y: number } | null> {
  return page.evaluate(
    ({ restMargin, channelMargin, widestCoordinates }) => {
      const ANCHOR_HEIGHT_RATIO = 0.3;
      const readoutBox = (() => {
        const readout = document.querySelector('[data-testid="map-readout"]');
        const scale = readout?.querySelector('[data-chrome="scale-bar"]');
        if (!(readout && scale)) {
          return null;
        }
        const box = readout.getBoundingClientRect();
        const coordinates = readout.querySelector(
          '[data-chrome="cursor-coordinates"]',
        );
        const zoom = readout.querySelector('[data-testid="zoom-level"]');
        const source = coordinates ?? scale;
        const style = getComputedStyle(source);
        const probe = document.createElement("span");
        probe.style.font = style.font;
        probe.style.fontVariantNumeric = "tabular-nums";
        probe.style.position = "absolute";
        probe.style.whiteSpace = "pre";
        probe.textContent = widestCoordinates;
        document.body.append(probe);
        const textWidth = probe.getBoundingClientRect().width;
        probe.remove();
        const padding =
          Number.parseFloat(style.paddingLeft) +
          Number.parseFloat(style.paddingRight);
        const positionShown =
          coordinates !== null && coordinates.firstElementChild !== zoom;
        const zoomGap = zoom
          ? Number.parseFloat(getComputedStyle(zoom).marginInlineStart)
          : 0;
        const grownWidth = (() => {
          if (!coordinates) {
            return textWidth + padding;
          }
          const shownWidth = coordinates.getBoundingClientRect().width;
          return positionShown ? shownWidth : shownWidth + textWidth + zoomGap;
        })();
        return {
          left: Math.min(box.left, box.right - grownWidth),
          right: Math.max(box.right, box.left + grownWidth),
          top: box.top - box.height,
          bottom: box.bottom,
        };
      })();
      const underReadout = (x: number, y: number) =>
        readoutBox !== null &&
        x >= readoutBox.left - channelMargin &&
        x <= readoutBox.right + channelMargin &&
        y >= readoutBox.top - channelMargin &&
        y <= readoutBox.bottom + channelMargin;
      const centreX = document.documentElement.clientWidth / 2;
      const centreY =
        document.documentElement.clientHeight * ANCHOR_HEIGHT_RATIO;
      const nearestWithRoom = (margin: number) => {
        let best: { x: number; y: number } | null = null;
        let bestDistance = Number.POSITIVE_INFINITY;
        for (
          let y = channelMargin;
          y < document.documentElement.clientHeight;
          y += channelMargin
        ) {
          for (let x = channelMargin; x < centreX * 2; x += channelMargin) {
            const distance = Math.hypot(x - centreX, y - centreY);
            if (underReadout(x, y) || distance >= bestDistance) {
              continue;
            }
            const isMap = (dx: number, dy: number) =>
              document.elementFromPoint(x + dx, y + dy) instanceof
              HTMLCanvasElement;
            const surrounded = [-margin, 0, margin].every((dy) =>
              [-margin, 0, margin].every((dx) => isMap(dx, dy)),
            );
            if (surrounded) {
              best = { x, y };
              bestDistance = distance;
            }
          }
        }
        return best;
      };
      return nearestWithRoom(restMargin) ?? nearestWithRoom(channelMargin);
    },
    {
      restMargin: REST_MARGIN_PX,
      channelMargin: CHANNEL_MARGIN_PX,
      widestCoordinates: WIDEST_COORDINATES_TEXT,
    },
  );
}

/**
 * Moves the pointer onto the free part of the map (see {@link findFreeMapPoint})
 * and waits for the readout to show the cursor coordinates. Fails when no free
 * part of the map lies outside the readout's grown footprint.
 *
 * The chrome moves for a few frames after a state is entered (the map key
 * settles under the search panel), and a loaded runner takes longer, so the
 * free point is found once the layout is still and again on every trip: a
 * point chosen mid-move can be under the map key by the time the pointer
 * arrives, and a pointer on the key leaves the map and shows no coordinates.
 */
async function hoverFreeMap(mapPage: MapPage): Promise<void> {
  const page = mapPage.page;
  await waitForStableLayout(page);
  // The map ignores the pointer while it is still moving to a new pin, so the
  // pointer travels onto the point again until the readout has the position.
  await expect(async () => {
    const point = await findFreeMapPoint(page);
    if (!point) {
      throw new Error(
        "No free part of the map outside the readout's grown footprint.",
      );
    }
    await page.mouse.move(point.x - STEP_BEFORE_HOVER_PX, point.y);
    await page.mouse.move(point.x, point.y, { steps: 3 });
    await expect(page.getByTestId("map-readout")).toContainText(
      COORDINATES_PATTERN,
      { timeout: HOVER_TRIP_MS },
    );
  }).toPass({ timeout: HOVER_TIMEOUT_MS });
}

/**
 * The sizes where the readout can be taller than the credits slot: a window
 * narrower than 768 px, which shows the coordinates under the scale bar, and
 * the short landscape phone, which is in the side panel layout and also shows
 * the zoom. Wider screens keep the readout beside the popover with room to spare.
 */
const TALL_READOUT_VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
] as const;

/**
 * The chrome states the cursor test walks: the ones with no sheet or side
 * panel open. With a sheet open the credits popover is closed and the whole
 * row is lifted, which the collision test above and the unit test of the lift
 * cover; and on the CI runner the pointer did not reach the map again after a
 * sheet opened (a resting pointer there never showed the coordinates), so
 * those states cannot be held for this test.
 */
const POINTER_OVER_MAP_STATES = [
  "rest",
  "search open",
  "measure active",
  "draw active",
  "attribution open",
] as const satisfies readonly (typeof CHROME_STATES)[number][];

/*
 * The bottom row at its tallest (issue: stop the bottom row overlapping at the
 * smallest screen sizes). On a desktop pointer with imperial units, the cursor
 * coordinates at their widest and the open key of six layers (the tallest
 * case), the scale bar, the coordinates and the credits popover share the
 * bottom row in the states of {@link POINTER_OVER_MAP_STATES}, and none of them
 * collides. The other tests
 * leave the pointer off the map, so the readout is only the scale bar there,
 * and a touch screen never shows the coordinates, so this runs on the desktop
 * pointer project only.
 *
 * The credits state is entered with a click and the pointer then goes back to
 * the map. That models the paths where credits and coordinates are on screen
 * together (the first showing after the map starts, and opening the credits
 * from the keyboard), not a mouse click on the button: the pointer leaving the
 * map clears the coordinates.
 */
for (const viewport of TALL_READOUT_VIEWPORTS) {
  test(
    `the bottom row never collides with the cursor readout at ${viewport.width}x${viewport.height}`,
    viewportDetails(viewport),
    async ({ page, mapPage, isMobile }) => {
      test.skip(isMobile, "The cursor coordinates need a fine pointer.");
      await mockLayerProviders(page);
      await seedStoredSettings(page, { units: "imperial" });
      await page.setViewportSize(viewport);
      await scriptSearch(page);
      await mapPage.goto(`${WIDEST_COORDINATES_VIEW}&${KEYED_LAYERS.slice(1)}`);

      await collapseCredits(mapPage);
      await setMapKey(mapPage, "open");
      for (const state of POINTER_OVER_MAP_STATES) {
        await test.step(state, async () => {
          await enterState(mapPage, state);
          await hoverFreeMap(mapPage);
          await waitForStableLayout(page);
          const report = await inspectChromeLayout(page);
          const context = `${state}: ${JSON.stringify(report.boxes)}`;
          expect(report.overlaps, context).toEqual([]);
          expect(report.outside, context).toEqual([]);
          expect(report.obscured, context).toEqual([]);
          await leaveState(mapPage, state);
        });
      }
    },
  );
}

/**
 * The sizes where the readout, even with the cursor coordinates at their
 * widest, ends well before the credits popover begins.
 */
const WIDE_READOUT_VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
] as const;

/**
 * How far the bottom of the credits popover is above the top of the credits
 * button. Fails when either is not on screen.
 */
async function creditsGap(mapPage: MapPage): Promise<number> {
  const [button, region] = await Promise.all([
    mapPage.creditsButton.boundingBox(),
    mapPage.creditsRegion.boundingBox(),
  ]);
  if (!(button && region)) {
    throw new Error("The credits button or popover has no box.");
  }
  return button.y - (region.y + region.height);
}

/*
 * The credits popover rises over the bottom row only where the readout and the
 * popover share width. On a wide screen the readout (the scale bar and zoom,
 * and the cursor coordinates while the pointer is on the map) never reaches the
 * popover, so the popover sits within one gap of the button, both with the
 * pointer on the button and with it resting on the map (the first showing, and
 * opening the credits from the keyboard).
 */
for (const viewport of WIDE_READOUT_VIEWPORTS) {
  test(
    `the credits popover stays next to its button with the cursor coordinates showing at ${viewport.width}x${viewport.height}`,
    viewportDetails(viewport),
    async ({ page, mapPage, isMobile }) => {
      test.skip(isMobile, "The cursor coordinates need a fine pointer.");
      await mockLayerProviders(page);
      await seedStoredSettings(page, { units: "imperial" });
      await page.setViewportSize(viewport);
      await scriptSearch(page);
      await mapPage.goto(`${WIDEST_COORDINATES_VIEW}&${KEYED_LAYERS.slice(1)}`);

      await collapseCredits(mapPage);
      await mapPage.creditsButton.click();
      await expect(mapPage.creditsRegion).toBeVisible();
      await waitForStableLayout(page);
      const gapWithPointerOnButton = await creditsGap(mapPage);

      await hoverFreeMap(mapPage);
      await waitForStableLayout(page);
      const gapWithCoordinates = await creditsGap(mapPage);

      expect(
        gapWithPointerOnButton,
        "pointer on the button",
      ).toBeLessThanOrEqual(CHROME_GAP_PX);
      expect(gapWithCoordinates, "pointer on the map").toBeLessThanOrEqual(
        CHROME_GAP_PX,
      );
    },
  );
}

/** A narrow desktop window, where the popover and the readout share width. */
const SHARED_WIDTH_VIEWPORT = { width: 390, height: 844 } as const;

/**
 * The popover's top edge on every frame while `action` runs and the layout
 * settles after it.
 */
async function recordCreditsTops(
  mapPage: MapPage,
  action: () => Promise<void>,
): Promise<number[]> {
  const page = mapPage.page;
  await mapPage.creditsRegion.evaluate((region) => {
    const tops: number[] = [];
    let running = true;
    const sample = () => {
      tops.push(region.getBoundingClientRect().top);
      if (running) {
        requestAnimationFrame(sample);
      }
    };
    requestAnimationFrame(sample);
    Object.assign(window, {
      stopCreditsRecording: () => {
        running = false;
        return tops;
      },
    });
  });
  await action();
  await waitForStableLayout(page);
  return page.evaluate(() =>
    (
      window as unknown as { stopCreditsRecording: () => number[] }
    ).stopCreditsRecording(),
  );
}

/** A difference smaller than this, in pixels, is not a move. */
const SAME_POSITION_PX = 0.5;

/**
 * The whole move from the first frame to the last, and how many frames showed
 * the popover somewhere between the two (none when it jumps).
 */
function creditsMoves(tops: readonly number[]): {
  total: number;
  between: number;
} {
  const first = tops.at(0);
  const last = tops.at(-1);
  if (first === undefined || last === undefined) {
    throw new Error("The popover was not sampled on any frame.");
  }
  const low = Math.min(first, last) + SAME_POSITION_PX;
  const high = Math.max(first, last) - SAME_POSITION_PX;
  return {
    total: Math.abs(last - first),
    between: tops.filter((top) => top > low && top < high).length,
  };
}

/**
 * Opens the credits at {@link SHARED_WIDTH_VIEWPORT}, then moves the pointer
 * onto the map, where the cursor coordinates appear, and back onto the credits
 * button, where they go. Returns how the popover moved each way.
 */
async function movePointerOnAndOffMap(
  page: Page,
  mapPage: MapPage,
): Promise<{
  entering: ReturnType<typeof creditsMoves>;
  leaving: ReturnType<typeof creditsMoves>;
}> {
  await seedStoredSettings(page, { units: "imperial" });
  await page.setViewportSize(SHARED_WIDTH_VIEWPORT);
  await scriptSearch(page);
  await mapPage.goto(WIDEST_COORDINATES_VIEW);

  await collapseCredits(mapPage);
  await mapPage.creditsButton.click();
  await expect(mapPage.creditsRegion).toBeVisible();
  await waitForStableLayout(page);

  const entering = creditsMoves(
    await recordCreditsTops(mapPage, () => hoverFreeMap(mapPage)),
  );
  const leaving = creditsMoves(
    await recordCreditsTops(mapPage, async () => {
      await mapPage.creditsButton.hover();
      await expect(page.getByTestId("map-readout")).not.toContainText(
        COORDINATES_PATTERN,
      );
    }),
  );
  return { entering, leaving };
}

/*
 * Where the popover and the readout share width, the cursor coordinates change
 * the readout's height as the pointer enters or leaves the map, and the popover
 * rises or sinks with it. With motion allowed it does so over several frames
 * rather than at once: some frame shows it part of the way, in both
 * directions. With reduced motion it follows at once, as before.
 */
test.describe("credits popover offset", () => {
  test.describe("with motion allowed", () => {
    test.use({ reducedMotion: "no-preference" });

    test(`moves smoothly when the cursor coordinates appear and go at ${SHARED_WIDTH_VIEWPORT.width}x${SHARED_WIDTH_VIEWPORT.height}`, async ({
      page,
      mapPage,
      isMobile,
    }) => {
      test.skip(isMobile, "The cursor coordinates need a fine pointer.");
      const { entering, leaving } = await movePointerOnAndOffMap(page, mapPage);
      for (const [name, moves] of [
        ["pointer enters the map", entering],
        ["pointer leaves the map", leaving],
      ] as const) {
        expect(moves.total, name).toBeGreaterThan(0);
        expect(moves.between, name).toBeGreaterThan(0);
      }
    });
  });

  test(`follows the readout at once with reduced motion at ${SHARED_WIDTH_VIEWPORT.width}x${SHARED_WIDTH_VIEWPORT.height}`, async ({
    page,
    mapPage,
    isMobile,
  }) => {
    test.skip(isMobile, "The cursor coordinates need a fine pointer.");
    const { entering, leaving } = await movePointerOnAndOffMap(page, mapPage);
    for (const [name, moves] of [
      ["pointer enters the map", entering],
      ["pointer leaves the map", leaving],
    ] as const) {
      expect(moves.total, name).toBeGreaterThan(0);
      expect(moves.between, name).toBe(0);
    }
  });
});

/** The narrowest window that has the side panel layout. */
const NARROWEST_PANEL_VIEWPORT = { width: 768, height: 700 } as const;

/**
 * Where on the map the pointer rests: right of the side panel, so the cursor
 * coordinates stay on screen while the panel opens.
 */
const BESIDE_PANEL_POINTER = { xRatio: 0.75, yRatio: 0.3 } as const;

/*
 * The readout slides right when the side panel opens, without changing size.
 * The credits stay open while the panel opens from the keyboard, and the
 * popover, which sat beside the readout and next to its button, must not end
 * up over the readout's new place.
 */
test("the credits popover keeps clear of the readout when the side panel opens from the keyboard", async ({
  page,
  mapPage,
  isMobile,
}) => {
  test.skip(isMobile, "The cursor coordinates need a fine pointer.");
  await seedStoredSettings(page, { units: "imperial" });
  await page.setViewportSize(NARROWEST_PANEL_VIEWPORT);
  await scriptSearch(page);
  await mapPage.goto(WIDEST_COORDINATES_VIEW);

  await collapseCredits(mapPage);
  await mapPage.creditsButton.click();
  await expect(mapPage.creditsRegion).toBeVisible();
  await page.mouse.move(
    NARROWEST_PANEL_VIEWPORT.width * BESIDE_PANEL_POINTER.xRatio,
    NARROWEST_PANEL_VIEWPORT.height * BESIDE_PANEL_POINTER.yRatio,
    { steps: 3 },
  );
  await expect(page.getByTestId("map-readout")).toContainText(
    COORDINATES_PATTERN,
  );
  await waitForStableLayout(page);
  expect(
    (await inspectChromeLayout(page)).overlaps,
    "before the panel opens",
  ).toEqual([]);

  await mapPage.mapOptionsButton.focus();
  await page.keyboard.press("Enter");
  await expect(mapPage.sheet).toHaveAttribute("data-state", "open");
  await expect(mapPage.creditsRegion).toBeVisible();
  await expect(page.getByTestId("map-readout")).toContainText(
    COORDINATES_PATTERN,
  );
  await waitForStableLayout(page);
  const report = await inspectChromeLayout(page);
  expect(report.overlaps, JSON.stringify(report.boxes)).toEqual([]);
});

/*
 * The map key and the first-visit tour card together. Tour step 1 asks a new
 * visitor to turn a layer on, so the first key a person sees appears under
 * the tour's next card. They share the cell under the search pill, and the
 * key keeps clear of the card (or gives way to it).
 */
test.describe("tour card with the map key", () => {
  test.use({ firstVisit: true });

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ] as const) {
    test(
      `share the screen at ${viewport.width}x${viewport.height}`,
      viewportDetails(viewport),
      async ({ page, mapPage }) => {
        await mockLayerProviders(page);
        await page.setViewportSize(viewport);
        await startFirstVisit(mapPage, "light");
        await advanceTourTo(mapPage, "step 1");

        await mapPage.openMapOptions();
        await page
          .getByTestId("layer-earthquakes")
          .getByRole("switch", {
            name: mapPage.messages["layer.earthquakes.name"],
          })
          .click();
        await expect(
          page.getByRole("heading", {
            name: mapPage.messages["app.tour.mapShape.heading"],
          }),
        ).toBeVisible();
        await mapPage.sheetClose.click();
        await expect(mapPage.sheet).toHaveAttribute("data-state", "closed");

        await expectTourLayout(
          mapPage,
          "tour step 2 with the key",
          "as it fits",
        );
        await expect(mapPage.mapKey).toBeVisible();
        const [tour, key] = await Promise.all([
          page.getByTestId("tour-card").boundingBox(),
          mapPage.mapKey.boundingBox(),
        ]);
        if (!(tour && key)) {
          throw new Error("The tour card or the map key has no box.");
        }
        expect(key.y, "the key starts below the tour card").toBeGreaterThan(
          tour.y + tour.height,
        );
      },
    );
  }
});

/*
 * The "Looking up what is here" line shares the bottom-centre slot with the
 * toolbars and banners. A tap's lookup is held until the line shows, then the
 * layout is read alone and with the credits popover open, in both themes at
 * every size of the matrix: the line must overlap, hide and leave nothing.
 */
for (const viewport of MATRIX_VIEWPORTS) {
  test(
    `the waiting line collides with nothing at ${viewport.width}x${viewport.height}`,
    viewportDetails(viewport),
    async ({ page, mapPage }) => {
      await scriptLayers(page, [IDENTIFY_FLOOD]);
      const service = await mockIdentifyData(page);
      service.set("flood", "hold");
      await page.setViewportSize(viewport);
      await mapPage.goto(
        "#layers=kind-identify-flood&map=7.00/30.00000/31.00000",
      );
      await collapseCredits(mapPage);
      await mapPage.host.click();
      await expect.poll(() => service.queries.length).toBe(1);
      await page.clock.runFor(IDENTIFY_FEEDBACK_MS + TIMER_SLACK_MS);
      const line = page.getByTestId("identify-status");
      await expect(line).toBeVisible();

      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await expect(page.locator("html")).toHaveAttribute(
          "data-theme",
          colorScheme,
        );
        for (const credits of ["collapsed", "open"] as const) {
          await test.step(`${colorScheme}, credits ${credits}`, async () => {
            const open = (await mapPage.creditsRegion.isVisible()) === true;
            if ((credits === "open") !== open) {
              await mapPage.creditsButton.click();
            }
            await waitForStableLayout(page);
            const report = await inspectChromeLayout(page);
            const context = JSON.stringify(report.boxes);
            expect(report.overlaps, context).toEqual([]);
            expect(report.outside, context).toEqual([]);
            expect(report.obscured, context).toEqual([]);
            await expect(line).toBeVisible();
          });
        }
      }
    },
  );
}
