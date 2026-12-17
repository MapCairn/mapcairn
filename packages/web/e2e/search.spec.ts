// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import { tabKey } from "./support/keys";
import { GEOCODER_SEARCH_PATTERN } from "./support/network";
import {
  SAMPLE_RESULTS,
  scriptSearch,
  searchedQueries,
  updateSearchScript,
} from "./support/services";
import {
  ANY_DEBOUNCE_MS,
  settleFrames,
  TIMER_SLACK_MS,
} from "./support/timers";

/** How many lines an element's text is set on. */
function linesOfText(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return new Set(
      [...range.getClientRects()]
        .filter((rect) => rect.width > 0)
        .map((rect) => Math.round(rect.top)),
    ).size;
  });
}

test.describe("search", () => {
  test.use({ reducedMotion: "reduce" });

  test("is an ARIA 1.2 combobox whose results never take focus", async ({
    page,
    mapPage,
  }) => {
    await scriptSearch(page);
    await page.clock.install();
    await mapPage.goto();
    const input = mapPage.searchInput;

    await expect(mapPage.searchLandmark).toBeVisible();
    await expect(input).toHaveAttribute("aria-autocomplete", "list");
    await expect(input).toHaveAttribute("aria-expanded", "false");
    const listboxId = await input.getAttribute("aria-controls");
    expect(listboxId).toBeTruthy();
    // The list is hidden until there are results, so find it by test id.
    await expect(
      mapPage.page.getByTestId("location-search-results"),
    ).toHaveAttribute("id", listboxId ?? "");

    await input.focus();
    await page.keyboard.type("cape");
    // Typing alone never searches the geocoder (Nominatim forbids autocomplete;
    // suggestions come from Photon, which suggestions.spec covers). Absence
    // has no event to wait for, so run the clock well past any debounce first.
    await expect(mapPage.searchSubmit).not.toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await page.clock.runFor(ANY_DEBOUNCE_MS);
    await settleFrames(page);
    expect(await searchedQueries(page)).toEqual([]);
    await expect(input).toHaveAttribute("aria-expanded", "false");

    await page.keyboard.press("Enter");
    await expect(mapPage.searchOptions).toHaveText([
      /Cape Town/,
      /Cape Coast/,
      /Cape Cod/,
    ]);
    await expect(input).toHaveAttribute("aria-expanded", "true");
    await expect(input).not.toHaveAttribute("aria-activedescendant", /.+/);
    await expect.poll(() => mapPage.announcements()).toContain("3 results");

    const options = mapPage.searchOptions;
    const activeIs = async (index: number) => {
      const id = await options.nth(index).getAttribute("id");
      await expect(input).toHaveAttribute("aria-activedescendant", id ?? "");
      await expect(options.nth(index)).toHaveAttribute("aria-selected", "true");
      await expect(input).toBeFocused();
    };

    await page.keyboard.press("ArrowDown");
    await activeIs(0);
    await page.keyboard.press("ArrowDown");
    await activeIs(1);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await activeIs(0);
    await page.keyboard.press("ArrowUp");
    await activeIs(2);
    await page.keyboard.press("Home");
    await expect(input).not.toHaveAttribute("aria-activedescendant", /.+/);

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(input).toHaveValue("Cape Town");
    await expect(input).toHaveAttribute("aria-expanded", "false");
    await expect(input).toBeFocused();
    await expect
      .poll(async () => (await mapPage.hashView())?.lat)
      .toBeCloseTo(SAMPLE_RESULTS[0]?.centre.lat ?? 0, 2);
    expect((await mapPage.hashView())?.zoom).toBe(14);

    // Filling the box with the label must not search for it again.
    await page.clock.runFor(ANY_DEBOUNCE_MS);
    await settleFrames(page);
    expect(await searchedQueries(page)).toEqual(["cape"]);
    await expect(mapPage.searchPanel).toBeHidden();
  });

  test("a result with bounds fits them, and a click keeps focus in the box", async ({
    page,
    mapPage,
  }) => {
    await scriptSearch(page);
    await mapPage.goto();
    await mapPage.search("cape");
    await mapPage.searchOptions.filter({ hasText: "Cape Cod" }).click();
    await expect(mapPage.searchInput).toHaveValue("Cape Cod");
    await expect(mapPage.searchInput).toBeFocused();
    await expect
      .poll(async () => (await mapPage.hashView())?.lng ?? 0)
      .toBeLessThan(-69.9);
    const view = await mapPage.hashView();
    expect(view?.lng).toBeGreaterThan(-70.7);
    expect(view?.zoom).toBeGreaterThan(6);
    expect(view?.zoom).toBeLessThanOrEqual(16);
  });

  test("Escape closes the list, then clears the text, then reaches the page", async ({
    page,
    mapPage,
  }) => {
    await scriptSearch(page);
    await mapPage.goto();
    await mapPage.search("cape");
    await expect(mapPage.searchOptions).toHaveCount(3);

    await page.keyboard.press("Escape");
    await expect(mapPage.searchInput).toHaveAttribute("aria-expanded", "false");
    await expect(mapPage.searchInput).toHaveValue("cape");
    await page.keyboard.press("Escape");
    await expect(mapPage.searchInput).toHaveValue("");
    await expect(mapPage.searchInput).toBeFocused();

    await mapPage.search("cape");
    await expect(mapPage.searchOptions).toHaveCount(3);
    await mapPage.searchClear.click();
    await expect(mapPage.searchInput).toHaveValue("");
    await expect(mapPage.searchInput).toBeFocused();
    await expect(mapPage.searchClear).toHaveCount(0);
  });

  test("shows a searching state while a slow search runs", async ({
    page,
    mapPage,
  }) => {
    await scriptSearch(page, { delayMs: 2_000 });
    await mapPage.goto();
    await mapPage.search("cape");
    await expect(mapPage.searchPanel).toContainText("Searching...");
    await expect(mapPage.searchOptions).toHaveCount(3, { timeout: 5_000 });
    await expect(mapPage.searchPanel).not.toContainText("Searching...");
  });

  test("a newer query cancels an older one", async ({ page, mapPage }) => {
    const delayMs = 800;
    await scriptSearch(page, {
      delayMs,
      byQuery: { "cape t": SAMPLE_RESULTS.slice(0, 2) },
    });
    await page.clock.install();
    await mapPage.goto();
    await mapPage.search("cape");
    await expect(mapPage.searchPanel).toContainText("Searching...");
    await mapPage.search("cape t");
    await expect(mapPage.searchOptions).toHaveText([/Cape Town/, /Cape Coast/]);
    expect(await searchedQueries(page)).toEqual(["cape", "cape t"]);
    // Run the clock past the older search's answer, had it not been cancelled.
    await page.clock.runFor(delayMs + TIMER_SLACK_MS);
    await settleFrames(page);
    await expect(mapPage.searchOptions).toHaveCount(2);
  });

  test("the Search button searches, and Enter on the same text only reopens the list", async ({
    page,
    mapPage,
  }) => {
    await scriptSearch(page);
    await mapPage.goto();
    await expect(mapPage.searchSubmit).toHaveAttribute("aria-disabled", "true");
    await mapPage.searchInput.fill("cape");
    await mapPage.searchSubmit.click();
    await expect(mapPage.searchOptions).toHaveCount(3);
    await expect(mapPage.searchInput).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(mapPage.searchInput).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Enter");
    await expect(mapPage.searchInput).toHaveAttribute("aria-expanded", "true");
    expect(await searchedQueries(page)).toEqual(["cape"]);
  });

  test("the Search button is reachable from the box with Tab", async ({
    browserName,
    page,
    mapPage,
  }) => {
    await scriptSearch(page);
    await mapPage.goto();
    await mapPage.searchInput.fill("cape");
    // The Clear button comes first, then Commands, then Search.
    await page.keyboard.press(tabKey(browserName));
    await expect(mapPage.searchClear).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
    await expect(mapPage.commandsButton).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
    await expect(mapPage.searchSubmit).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(mapPage.searchOptions).toHaveCount(3);
  });

  test("says when nothing matched", async ({ page, mapPage }) => {
    await scriptSearch(page, { noMatch: ["zzzz"] });
    await mapPage.goto();
    await mapPage.search("zzzz");
    await expect(mapPage.searchPanel).toContainText(
      "Nothing matched that search.",
    );
    await expect(mapPage.searchOptions).toHaveCount(0);
    await expect.poll(() => mapPage.announcements()).toContain("No results");
    await page.keyboard.press("ArrowDown");
    await expect(mapPage.searchInput).not.toHaveAttribute(
      "aria-activedescendant",
      /.+/,
    );
  });

  test("offers Try again when search fails, and recovers", async ({
    page,
    mapPage,
  }) => {
    await scriptSearch(page, { fail: true });
    await mapPage.goto();
    await mapPage.search("cape");
    // The scripted provider throws a plain error, which reads as no answer.
    await expect(mapPage.searchPanel).toContainText(
      "Search service not reachable. Check your connection.",
    );
    await expect
      .poll(() => mapPage.announcements())
      .toContain("Search service not reachable. Check your connection.");
    // The message takes the room that is left: the button's words stay together.
    await expect.poll(() => linesOfText(mapPage.searchRetry)).toBe(1);

    await updateSearchScript(page, { fail: false });
    await mapPage.searchRetry.click();
    await expect(mapPage.searchInput).toBeFocused();
    await expect(mapPage.searchOptions).toHaveCount(3);
    await expect(mapPage.searchRetry).toHaveCount(0);
  });

  test("a coordinate pair is its own result, and Enter goes straight to it", async ({
    page,
    mapPage,
  }) => {
    await scriptSearch(page);
    await mapPage.goto();
    await mapPage.search("-26.2041, 28.0473");
    await expect(mapPage.searchInput).toHaveValue(
      "Coordinates 26.20410° S, 28.04730° E",
    );
    await expect(mapPage.searchInput).toBeFocused();
    await expect(mapPage.searchInput).toHaveAttribute("aria-expanded", "false");
    await expect(mapPage.searchOptions).toHaveCount(0);
    await expect(mapPage.searchPanel).not.toContainText("Searching");
    await expect
      .poll(() => mapPage.announcements())
      .toContain("Showing Coordinates 26.20410° S, 28.04730° E on the map.");
    await expect
      .poll(async () => (await mapPage.hashView())?.lat)
      .toBeCloseTo(-26.2041, 3);
    const view = await mapPage.hashView();
    expect(view?.lng).toBeCloseTo(28.0473, 3);
    expect(view?.zoom).toBe(14);
    expect(await searchedQueries(page)).toEqual([]);
  });

  test("degrees, minutes and seconds name the same place", async ({
    page,
    mapPage,
  }) => {
    await scriptSearch(page);
    await mapPage.goto();
    await mapPage.search(`26°12'14.8"S 28°02'50.3"E`);
    await expect(mapPage.searchInput).toHaveValue(
      "Coordinates 26.20411° S, 28.04731° E",
    );
    await expect
      .poll(async () => (await mapPage.hashView())?.lng)
      .toBeCloseTo(28.0473, 3);
    expect(await searchedQueries(page)).toEqual([]);
  });

  test("Enter with exactly one result goes to it: the map moves, the box names it, focus stays and it is announced", async ({
    page,
    mapPage,
  }) => {
    const capeTown = SAMPLE_RESULTS.slice(0, 1);
    await scriptSearch(page, { byQuery: { "cape town": capeTown } });
    await mapPage.goto();
    await mapPage.searchInput.focus();
    await mapPage.search("cape town");
    await expect(mapPage.searchInput).toHaveValue("Cape Town");
    await expect(mapPage.searchInput).toBeFocused();
    await expect(mapPage.searchInput).toHaveAttribute("aria-expanded", "false");
    await expect(mapPage.searchOptions).toHaveCount(0);
    await expect
      .poll(() => mapPage.announcements())
      .toContain("Showing Cape Town on the map.");
    await expect
      .poll(async () => (await mapPage.hashView())?.lat)
      .toBeCloseTo(-33.9249, 2);
    const view = await mapPage.hashView();
    expect(view?.lng).toBeCloseTo(18.4241, 2);
    expect(await searchedQueries(page)).toEqual(["cape town"]);
  });

  test("Enter with several results keeps the list and moves nothing", async ({
    page,
    mapPage,
  }) => {
    await scriptSearch(page);
    await mapPage.goto();
    const before = await mapPage.hashView();
    await mapPage.search("cape");
    await expect(mapPage.searchOptions).toHaveCount(3);
    await expect(mapPage.searchInput).toHaveValue("cape");
    await expect(mapPage.searchInput).toHaveAttribute("aria-expanded", "true");
    await expect.poll(() => mapPage.announcements()).toContain("3 results");
    expect(await mapPage.hashView()).toEqual(before);
  });

  test("text that only looks like numbers is searched as a place", async ({
    page,
    mapPage,
  }) => {
    await scriptSearch(page);
    await mapPage.goto();
    await mapPage.search("2196");
    await expect(mapPage.searchOptions).toHaveCount(3);
    await mapPage.search("02-123");
    await mapPage.search("12 34");
    await mapPage.search("95, 200");
    await expect
      .poll(() => searchedQueries(page))
      .toEqual(["2196", "02-123", "12 34", "95, 200"]);
  });

  test.describe("through the real Nominatim adapter", () => {
    test("a coordinate pair sends no request to the geocoder", async ({
      page,
      mapPage,
    }) => {
      const requests: string[] = [];
      page.on("request", (request) => {
        if (GEOCODER_SEARCH_PATTERN.test(request.url())) {
          requests.push(request.url());
        }
      });
      await mapPage.goto();
      await mapPage.search("-26.2041, 28.0473");
      await expect
        .poll(async () => (await mapPage.hashView())?.lat)
        .toBeCloseTo(-26.2041, 3);
      await mapPage.search("Soweto");
      await expect(mapPage.searchInput).toHaveValue(/Soweto/);
      expect(requests).toHaveLength(1);
      expect(requests[0]).toContain("Soweto");
    });

    test("finds places anywhere, with no coverage restriction, sending only the query", async ({
      page,
      mapPage,
    }) => {
      // Open on a known view: the address is only written when the map moves.
      await mapPage.goto("#map=6/-26.2/28");
      const request = page.waitForRequest(GEOCODER_SEARCH_PATTERN);
      await mapPage.search("Soweto");
      // The privacy policy says the query is sent, not the area on screen.
      const params = new URL((await request).url()).searchParams;
      expect(params.get("q")).toBe("Soweto");
      expect(params.get("viewbox")).toBeNull();
      await expect(mapPage.searchInput).toHaveValue(/Soweto/);
      await expect
        .poll(async () => (await mapPage.hashView())?.lng ?? 0)
        .toBeGreaterThan(27.75);
    });

    test("tells a rate limit apart from other failures", async ({
      page,
      mapPage,
    }) => {
      await page.route(GEOCODER_SEARCH_PATTERN, (route) =>
        route.fulfill({ status: 429, body: "" }),
      );
      await mapPage.goto();
      await mapPage.search("Soweto");
      await expect(mapPage.searchRetry).toBeVisible();
      await expect
        .poll(() => mapPage.announcements())
        .toContain("Too many searches. Wait a moment.");
    });

    test("says a refused sign-in and offers Try again", async ({
      page,
      mapPage,
    }) => {
      await page.route(GEOCODER_SEARCH_PATTERN, (route) =>
        route.fulfill({ status: 401, body: "" }),
      );
      await mapPage.goto();
      await mapPage.search("Soweto");
      await expect(mapPage.searchRetry).toBeVisible();
      await expect
        .poll(() => mapPage.announcements())
        .toContain("Access to search was refused.");
    });

    test("reports being offline when the network is down", async ({
      page,
      context,
      mapPage,
    }) => {
      await mapPage.goto();
      await page.route(GEOCODER_SEARCH_PATTERN, (route) => route.abort());
      await context.setOffline(true);
      await mapPage.search("Soweto");
      await expect(mapPage.searchRetry).toBeVisible();
      await expect
        .poll(() => mapPage.announcements())
        .toContain("You seem to be offline. Check your connection.");
      await context.setOffline(false);
    });
  });
});
