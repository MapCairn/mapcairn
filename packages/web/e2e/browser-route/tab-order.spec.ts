// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, type Locator, type Page, test } from "@playwright/test";
import { tabKey } from "../support/keys";
import { collapseCredits } from "../support/states";
import { openRoute, ROUTE_VIEWPORTS, type RouteLanguage } from "./route";

/*
 * Tab follows the order a person reads the layout in. Grid areas place every
 * slot, so only the DOM order has to agree with the picture: in the panel
 * layout the left column from the top (search, the bar, the side panel), then
 * the end stack on the right; in the sheet layout from the top down, so the
 * bar, which is the bottom edge, comes after the bottom row. Each step is named
 * by the chrome slot the focused control is in. Every title carries @a11y.
 */

const LANGUAGE: RouteLanguage = { tag: "en-XA", direction: "ltr" };
const PHONE = ROUTE_VIEWPORTS[0];
const DESKTOP = ROUTE_VIEWPORTS[2];
/** More presses than any layout has stops, so a walk that never wraps still ends. */
const MAX_STOPS = 40;

/** A stop of the walk: the slot it is in and where that slot lies on the page. */
interface Stop {
  readonly name: string;
  readonly left: number;
  readonly top: number;
}

/** The slot or part of the chrome root the focused element is in, `other` outside it. */
async function whereFocus(page: Page): Promise<Stop> {
  return page.evaluate(() => {
    let part = document.activeElement;
    while (part && !part.parentElement?.hasAttribute("data-chrome-root")) {
      part = part.parentElement;
    }
    if (!part) {
      return { name: "other", left: 0, top: 0 };
    }
    // The sheet is an element of its own whose surface carries the name and
    // the box that is on the page: the wrapper spans the whole grid area.
    const surface = part.hasAttribute("data-chrome")
      ? part
      : part.querySelector(":scope > [data-chrome]");
    const named = surface?.getAttribute("data-chrome");
    const box = (surface ?? part).getBoundingClientRect();
    return { name: named ?? "map", left: box.left, top: box.top };
  });
}

/**
 * Tabs round from `start` until focus comes back to it, recording each slot
 * once as it is entered, and returns the stops from the search pill on. Focus
 * is put on a bar button rather than the search field when a sheet is open,
 * because the sheet closes when the field takes focus.
 */
async function walk(
  page: Page,
  start: Locator,
  browserName: string,
): Promise<Stop[]> {
  await start.focus();
  const origin = await whereFocus(page);
  const visited = [origin];
  let last = origin.name;
  for (let stop = 0; stop < MAX_STOPS; stop += 1) {
    await page.keyboard.press(tabKey(browserName));
    const here = await whereFocus(page);
    if (here.name === origin.name && here.name !== last) {
      break;
    }
    if (here.name !== "other" && here.name !== last) {
      visited.push(here);
      last = here.name;
    }
  }
  const first = visited.findIndex((stop) => stop.name === "top-start");
  return [...visited.slice(first), ...visited.slice(0, first)];
}

/** Waits for the sheet's slide and every other animation to end, so the boxes are where they rest. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document.getAnimations().map((animation) => animation.finished),
    ),
  );
}

/** The stop with this name, which the walk must have reached. */
function stopNamed(stops: readonly Stop[], name: string): Stop {
  const found = stops.find((stop) => stop.name === name);
  if (found === undefined) {
    throw new Error(`The walk never reached ${name}.`);
  }
  return found;
}

/** Expects every stop of a layout after the first to lie strictly lower than the one before. */
function expectStrictlyDownwards(stops: readonly Stop[]): void {
  let above: Stop | undefined;
  for (const stop of stops) {
    if (above !== undefined) {
      expect(stop.top, `${stop.name} below ${above.name}`).toBeGreaterThan(
        above.top,
      );
    }
    above = stop;
  }
}

/** Expects the bar, the bottom edge of the sheet layout, to be lower than every other stop. */
function expectBarIsLowest(stops: readonly Stop[]): void {
  const bar = stopNamed(stops, "bar");
  for (const stop of stops.filter((other) => other.name !== "bar")) {
    expect(bar.top, `bar below ${stop.name}`).toBeGreaterThan(stop.top);
  }
}

for (const theme of ["light", "dark"] as const) {
  test.describe(`tab order in the ${theme} theme @a11y`, () => {
    test("goes down the left column, then to the end stack, in the panel layout @a11y", async ({
      page,
      browserName,
    }) => {
      await page.setViewportSize(DESKTOP);
      await page.emulateMedia({ colorScheme: theme });
      const mapPage = await openRoute(page, {
        route: "element",
        language: LANGUAGE,
        theme,
      });
      await collapseCredits(mapPage);
      await expect(mapPage.chrome).toHaveAttribute("data-layout", "panel");
      await mapPage.mapOptionsButton.click();
      await expect(mapPage.sheet).toBeVisible();

      await settle(page);
      const stops = await walk(page, mapPage.mapOptionsButton, browserName);

      expect(stops.map((stop) => stop.name)).toEqual([
        "top-start",
        "bar",
        "sheet",
        "end-stack",
        "map",
        "bottom-end",
      ]);
      const column = stops.slice(0, 3);
      expectStrictlyDownwards(column);
      const columnLeft = stopNamed(column, "top-start").left;
      for (const stop of column) {
        expect(stop.left, `${stop.name} in the left column`).toBe(columnLeft);
        expect(stopNamed(stops, "end-stack").left).toBeGreaterThan(stop.left);
      }
    });

    test("goes from the top down, with the bar last, in the sheet layout @a11y", async ({
      page,
      browserName,
    }) => {
      await page.setViewportSize(PHONE);
      await page.emulateMedia({ colorScheme: theme });
      const mapPage = await openRoute(page, {
        route: "element",
        language: LANGUAGE,
        theme,
      });
      await collapseCredits(mapPage);
      await expect(mapPage.chrome).toHaveAttribute("data-layout", "sheet");

      const stops = await walk(page, mapPage.searchInput, browserName);

      expect(stops.map((stop) => stop.name)).toEqual([
        "top-start",
        "end-stack",
        "map",
        "bottom-end",
        "bar",
      ]);
      expectBarIsLowest(stops);
    });

    test("keeps focus inside the open sheet when the layout changes, on its heading @a11y", async ({
      page,
    }) => {
      await page.setViewportSize(DESKTOP);
      await page.emulateMedia({ colorScheme: theme });
      const mapPage = await openRoute(page, {
        route: "element",
        language: LANGUAGE,
        theme,
      });
      await collapseCredits(mapPage);
      await expect(mapPage.chrome).toHaveAttribute("data-layout", "panel");
      await mapPage.mapOptionsButton.click();
      await expect(mapPage.sheet).toBeVisible();
      await settle(page);
      await mapPage.sheetClose.focus();
      await expect(mapPage.sheetClose).toBeFocused();

      await page.setViewportSize(PHONE);

      await expect(mapPage.chrome).toHaveAttribute("data-layout", "sheet");
      // The layout change moves the sheet in the DOM, which reconnects it; it
      // then puts focus on its heading, so a person is never left on <body>.
      await expect(mapPage.sheetHeading).toBeFocused();
    });

    test("goes from the sheet on to the map, and the bar is out of the way, with a sheet open in the sheet layout @a11y", async ({
      page,
      browserName,
    }) => {
      await page.setViewportSize(PHONE);
      await page.emulateMedia({ colorScheme: theme });
      const mapPage = await openRoute(page, {
        route: "element",
        language: LANGUAGE,
        theme,
      });
      await collapseCredits(mapPage);
      await expect(mapPage.chrome).toHaveAttribute("data-layout", "sheet");
      await mapPage.mapOptionsButton.click();
      await expect(mapPage.sheet).toBeVisible();
      await settle(page);

      // Search closes the sheet when it takes focus, so the walk ends where
      // the chrome ends and leaves the page.
      await mapPage.sheetClose.focus();
      const stops = [await whereFocus(page)];
      let last = stops[0]?.name;
      for (let step = 0; step < MAX_STOPS; step += 1) {
        await page.keyboard.press(tabKey(browserName));
        const here = await whereFocus(page);
        if (here.name === "other" || here.name === "top-start") {
          break;
        }
        if (here.name !== last) {
          stops.push(here);
          last = here.name;
        }
      }

      expect(stops.map((stop) => stop.name)).toEqual([
        "sheet",
        "map",
        "bottom-end",
      ]);
    });
  });
}
