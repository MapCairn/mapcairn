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

/** The slot or part of the chrome root the focused element is in, `other` outside it. */
async function whereFocus(page: Page): Promise<string> {
  return page.evaluate(() => {
    let part = document.activeElement;
    while (part && !part.parentElement?.hasAttribute("data-chrome-root")) {
      part = part.parentElement;
    }
    if (!part) {
      return "other";
    }
    // The sheet is an element of its own whose surface carries the name.
    const named =
      part.getAttribute("data-chrome") ??
      part.querySelector(":scope > [data-chrome]")?.getAttribute("data-chrome");
    return named ?? "map";
  });
}

/**
 * Tabs round from `start` until focus comes back to it, naming each slot once
 * as it is entered, and returns the names from the search pill on. Focus is
 * put on a bar button rather than the search field when a sheet is open,
 * because the sheet closes when the field takes focus.
 */
async function walk(
  page: Page,
  start: Locator,
  browserName: string,
): Promise<string[]> {
  await start.focus();
  const visited = [await whereFocus(page)];
  for (let stop = 0; stop < MAX_STOPS; stop += 1) {
    await page.keyboard.press(tabKey(browserName));
    const here = await whereFocus(page);
    if (here === visited[0] && visited.length > 1) {
      break;
    }
    if (here !== "other" && here !== visited[visited.length - 1]) {
      visited.push(here);
    }
  }
  const first = visited.indexOf("top-start");
  return [...visited.slice(first), ...visited.slice(0, first)];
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

      expect(await walk(page, mapPage.mapOptionsButton, browserName)).toEqual([
        "top-start",
        "bar",
        "sheet",
        "end-stack",
        "map",
        "bottom-end",
      ]);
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

      expect(await walk(page, mapPage.searchInput, browserName)).toEqual([
        "top-start",
        "end-stack",
        "map",
        "bottom-end",
        "bar",
      ]);
    });
  });
}
