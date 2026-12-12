// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { encodeShapes } from "@mapcairn/core";
import type { Locator, Page } from "@playwright/test";
import { hostMessage } from "../src/i18n/hostMessages";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { axeViolations } from "./support/a11y";
import {
  GEOCODER_REVERSE_PATTERN,
  GEOCODER_SEARCH_PATTERN,
  SUGGESTION_PATTERN,
} from "./support/network";
import { scriptSearch } from "./support/services";
import { collapseCredits, waitForStableLayout } from "./support/states";

/*
 * The Commands button and its shortcut on the reference site: the button opens
 * the palette and gives focus back to itself, Command + K or Ctrl + K opens it
 * from inside the map but never from a field elsewhere on the page, Help and
 * the dialog's footer name the keys, the site's own commands are there, and
 * the bar keeps every label at the sizes where it wraps.
 */

/** The two platforms the shortcut tells apart, with the modifier each presses. */
const PLATFORMS = [
  { platform: "MacIntel", modifier: "Meta", keys: "Command + K" },
  { platform: "Win32", modifier: "Control", keys: "Ctrl + K" },
] as const;

/**
 * The viewports where the bar has the least room, with the largest text size
 * checked, as a percentage of the page's root size. A short landscape screen
 * has no room for the search pill, the bar and the bottom row at that size, so
 * the bar scrolls inside the room it has and each button is reached by
 * scrolling (`bar-short-landscape.spec.ts`; DESIGN.md, "Layout and slots").
 */
const NARROW_VIEWPORTS = [
  { width: 320, height: 568, textPercent: 200 },
  { width: 390, height: 844, textPercent: 200 },
  { width: 844, height: 390, textPercent: 200 },
] as const;

/** Makes the page say it runs on `platform`, before any script of the page runs. */
async function pretendPlatform(page: Page, platform: string): Promise<void> {
  await page.addInitScript((name) => {
    Object.defineProperty(Navigator.prototype, "platform", {
      get: () => name,
    });
    // The page reads the user-agent data first, where a browser has it.
    Object.defineProperty(Navigator.prototype, "userAgentData", {
      get: () => undefined,
    });
  }, platform);
}

/** Opens the map with the platform named, and waits for the layout to rest. */
async function openOn(
  page: Page,
  mapPage: MapPage,
  platform: string,
): Promise<void> {
  await pretendPlatform(page, platform);
  await mapPage.goto();
  await collapseCredits(mapPage);
}

test.describe("the Commands button", () => {
  test.use({ fastCredits: true });

  test("opens the palette, and Escape gives focus back to the button", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto();
    await collapseCredits(mapPage);
    await mapPage.commandsButton.click();
    await expect(page.getByTestId("palette")).toBeVisible();
    await expect(page.getByTestId("palette-input")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("palette")).toBeHidden();
    await expect(mapPage.commandsButton).toBeFocused();
  });

  test("offers the site's own commands, and a command that leaves the page goes to it", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.commandsButton.click();
    const options = page.getByTestId("palette-option");
    await expect(
      options.filter({ hasText: mapPage.messages["settings.privacy.link"] }),
    ).toHaveCount(1);
    await expect(
      options.filter({ hasText: hostMessage("host.credits.about") }),
    ).toHaveCount(1);
    const source = options.filter({
      hasText: hostMessage("palette.site.source"),
    });
    await expect(source).toHaveCount(1);
    // The row says, in words, that it opens GitHub.
    await expect(source).toContainText(
      hostMessage("palette.site.sourceDetail"),
    );
    await options
      .filter({ hasText: mapPage.messages["settings.privacy.link"] })
      .click();
    await expect(page).toHaveURL(/\/privacy$/);
  });

  test("the source command opens the repository in a new tab", async ({
    page,
    mapPage,
  }) => {
    await page
      .context()
      .route(/github\.com/, (route) =>
        route.fulfill({ status: 200, body: "" }),
      );
    await mapPage.goto();
    await mapPage.commandsButton.click();
    const opened = page.waitForEvent("popup");
    await page
      .getByTestId("palette-option")
      .filter({ hasText: hostMessage("palette.site.source") })
      .click();
    const popup = await opened;
    expect(popup.url()).toContain("github.com");
    expect(await popup.evaluate(() => window.opener)).toBeNull();
  });
});

test.describe("a drawn shape in the palette", () => {
  test.use({ fastCredits: true, reducedMotion: "reduce" });

  test("is found by its name, and Enter opens Draw on it", async ({
    page,
    mapPage,
  }) => {
    // A shared link's shapes are loaded with Draw closed.
    const shapes = encodeShapes([
      {
        id: "shape-1",
        kind: "polygon",
        label: "Area 1",
        done: true,
        vertices: [
          { lat: 48.8566, lng: 2.3522 },
          { lat: 48.8566, lng: 2.3562 },
          { lat: 48.8596, lng: 2.3542 },
        ],
      },
    ]);
    await mapPage.goto(`#map=15.00/48.85660/2.35220&shapes=${shapes}`);
    await expect(mapPage.drawToolbar).toHaveCount(0);

    await mapPage.commandsButton.click();
    await page.getByTestId("palette-input").fill("area 1");
    // The Search row is there too, and is not the one Enter must pick.
    const option = page
      .getByTestId("palette-option")
      .filter({ hasText: /^Area 1/ });
    await expect(option).toHaveCount(1);
    await expect(option).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");

    await expect(page.getByTestId("palette")).toBeHidden();
    await expect(mapPage.drawToolbar).toBeVisible();
    await expect(mapPage.drawStatus).toHaveText("Area 1");
  });
});

/** The edge of Web Mercator's world at a zoom, in pixels, for the 512 px tiles the map draws. */
const WORLD_TILE_PX = 512;

/** Pixels down the map, from its centre, of a latitude at a zoom. */
function mercatorY(lat: number, zoom: number): number {
  const radians = (lat * Math.PI) / 180;
  const y = Math.log(Math.tan(Math.PI / 4 + radians / 2));
  return (-y / (2 * Math.PI)) * WORLD_TILE_PX * 2 ** zoom;
}

test.describe("a drawn shape chosen from the palette, fitted to the map", () => {
  test.use({ fastCredits: true, reducedMotion: "reduce" });

  const SOUTH = 48.84;
  const NORTH = 48.88;
  const viewports = [
    { width: 820, height: 1180 },
    { width: 1440, height: 900 },
  ];

  for (const viewport of viewports) {
    test(`ends above the Draw toolbar at ${viewport.width}x${viewport.height}`, async ({
      page,
      mapPage,
    }) => {
      await page.setViewportSize(viewport);
      const shapes = encodeShapes([
        {
          id: "shape-1",
          kind: "polygon",
          label: "Area 1",
          done: true,
          vertices: [
            { lat: SOUTH, lng: 2.3 },
            { lat: SOUTH, lng: 2.4 },
            { lat: NORTH, lng: 2.4 },
            { lat: NORTH, lng: 2.3 },
          ],
        },
      ]);
      await mapPage.goto(`#map=9.00/48.86000/2.35000&shapes=${shapes}`);

      await mapPage.commandsButton.click();
      await page.getByTestId("palette-input").fill("area 1");
      await page.keyboard.press("Enter");
      await expect(mapPage.drawToolbar).toBeVisible();

      /** How far the shape's lower edge is above the toolbar's top, from the view the address names. */
      const clearance = async (): Promise<number> => {
        const [zoom, lat] = (page.url().match(/map=([\d.]+)\/(-?[\d.]+)/) ?? [])
          .slice(1)
          .map(Number);
        const toolbar = await mapPage.drawToolbar.boundingBox();
        if (zoom === undefined || lat === undefined || toolbar === null) {
          return Number.NEGATIVE_INFINITY;
        }
        const southEdge =
          viewport.height / 2 + mercatorY(SOUTH, zoom) - mercatorY(lat, zoom);
        return toolbar.y - southEdge;
      };
      await expect.poll(clearance).toBeGreaterThan(0);
    });
  }
});

test.describe("the shortcut", () => {
  test.use({ fastCredits: true });

  for (const { platform, modifier, keys } of PLATFORMS) {
    test.describe(`on ${platform}`, () => {
      test(`${modifier}+K opens the palette from the map, the search field and the Layers panel`, async ({
        page,
        mapPage,
      }) => {
        await openOn(page, mapPage, platform);
        const palette = page.getByTestId("palette");

        await mapPage.focusMap();
        await page.keyboard.press(`${modifier}+K`);
        await expect(palette).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(palette).toBeHidden();
        await expect(mapPage.region).toBeFocused();

        await mapPage.searchInput.focus();
        await page.keyboard.press(`${modifier}+K`);
        await expect(palette).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(palette).toBeHidden();
        await expect(mapPage.searchInput).toBeFocused();

        await mapPage.mapOptionsButton.click();
        await expect(mapPage.sheet).toHaveAttribute("data-state", "open");
        await mapPage.sheetHeading.focus();
        await page.keyboard.press(`${modifier}+K`);
        await expect(palette).toBeVisible();
      });

      test(`Escape and then ${modifier}+K at once opens it again`, async ({
        page,
        mapPage,
      }) => {
        await openOn(page, mapPage, platform);
        const palette = page.getByTestId("palette");
        await mapPage.focusMap();
        await page.keyboard.press(`${modifier}+K`);
        await expect(palette).toBeVisible();

        await page.keyboard.press("Escape");
        await page.keyboard.press(`${modifier}+K`);

        await expect(palette).toBeVisible();
        await expect(page.getByTestId("palette-input")).toBeFocused();
      });

      test(`${modifier}+K after typing in the search box opens it, and the typing is still there after`, async ({
        page,
        mapPage,
      }) => {
        await openOn(page, mapPage, platform);
        await mapPage.searchInput.fill("Cape");

        await page.keyboard.press(`${modifier}+K`);
        await expect(page.getByTestId("palette")).toBeVisible();
        await page.keyboard.press("Escape");

        await expect(page.getByTestId("palette")).toBeHidden();
        await expect(mapPage.searchInput).toBeFocused();
        await expect(mapPage.searchInput).toHaveValue("Cape");
      });

      test(`${modifier}+K works from a fresh load, with focus on the page itself`, async ({
        page,
        mapPage,
      }) => {
        await openOn(page, mapPage, platform);
        await page.evaluate(() => {
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
        });

        await page.keyboard.press(`${modifier}+K`);

        await expect(page.getByTestId("palette")).toBeVisible();
      });

      test(`the other platform's modifier does nothing, and the button names ${keys}`, async ({
        page,
        mapPage,
      }) => {
        await openOn(page, mapPage, platform);
        const other = modifier === "Meta" ? "Control" : "Meta";
        await mapPage.focusMap();
        await page.keyboard.press(`${other}+K`);
        await expect(page.getByTestId("palette")).toBeHidden();
        await expect(mapPage.commandsButton).toHaveAttribute(
          "aria-keyshortcuts",
          `${modifier}+K`,
        );
      });

      test(`the dialog's footer says just ${keys} where there is a fine pointer, and nothing on a touch screen`, async ({
        page,
        mapPage,
        isMobile,
      }) => {
        await openOn(page, mapPage, platform);
        await mapPage.commandsButton.click();
        await expect(page.getByTestId("palette")).toBeVisible();
        const footer = page.getByTestId("palette-footer");
        if (isMobile) {
          await expect(footer).toHaveCount(0);
          return;
        }
        await expect(footer).toHaveText(keys);
      });

      test(`Help lists ${keys}`, async ({ page, mapPage, isMobile }) => {
        // Help leaves its Keyboard topic out for a touch screen.
        test.skip(isMobile, "the Keyboard topic is for a fine pointer");
        await openOn(page, mapPage, platform);
        await mapPage.openSettings();
        const keyboard = page.getByTestId("help-keyboard");
        await expect(
          keyboard.getByText(mapPage.messages["keyHelp.map.palette"]),
        ).toBeVisible();
        await expect(keyboard.getByText(keys, { exact: true })).toBeVisible();
      });
    });
  }

  test("does nothing in a field outside the map", async ({ page, mapPage }) => {
    await openOn(page, mapPage, "Win32");
    await page.evaluate(() => {
      const field = document.createElement("input");
      field.id = "outside-field";
      field.setAttribute("aria-label", "Outside field");
      document.body.append(field);
    });
    await page.locator("#outside-field").focus();
    await page.keyboard.press("Control+K");
    await expect(page.getByTestId("palette")).toBeHidden();
    await expect(page.locator("#outside-field")).toBeFocused();
  });
});

test.describe("the bar keeps every label", () => {
  test.use({ fastCredits: true, reducedMotion: "reduce" });

  for (const language of [null, "en-XA"] as const) {
    test.describe(language ?? "English", () => {
      test.use({ language });

      for (const viewport of NARROW_VIEWPORTS) {
        test(`at ${viewport.textPercent} percent text and ${viewport.width}x${viewport.height}`, async ({
          page,
          mapPage,
        }) => {
          await page.setViewportSize(viewport);
          await mapPage.goto();
          await page.evaluate((percent) => {
            document.documentElement.style.fontSize = `${percent}%`;
          }, viewport.textPercent);
          await waitForStableLayout(page);
          await collapseCredits(mapPage);
          await expect(page.locator('[data-chrome="bar"]')).toHaveAttribute(
            "data-crowded",
            "false",
          );

          const m = mapPage.messages;
          const labels = [
            m["chrome.bar.layers"],
            m["chrome.bar.directions"],
            m["chrome.bar.draw"],
            m["chrome.bar.settings"],
          ];
          // Commands is in the pill or in the bar, whichever has the room.
          await mapPage.commandsButton.scrollIntoViewIfNeeded();
          await expect(mapPage.commandsButton).toBeInViewport({ ratio: 1 });
          for (const label of labels) {
            const button = mapPage.toolBar.getByRole("button", {
              name: label,
              exact: true,
            });
            // The capped bar scrolls at large text: every button must be reachable.
            await button.scrollIntoViewIfNeeded();
            await expect(button).toBeInViewport({ ratio: 1 });
            const clipped = await button.evaluate(
              (element) => element.scrollWidth > element.clientWidth,
            );
            expect(clipped, `${label} is not cut off`).toBe(false);
            expect(await button.textContent()).toContain(label);
            expect(
              await wordsSplit(button),
              `${label} keeps each of its words whole`,
            ).toEqual([]);
          }
        });
      }
    });
  }

  test("takes under half the screen at 320x568 and 200 percent text", async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await mapPage.goto();
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await waitForStableLayout(page);
    await collapseCredits(mapPage);

    const box = await mapPage.toolBar.boundingBox();
    expect(box).not.toBeNull();
    // A literal half, not the cap's own constant, which would agree with itself.
    expect((box?.height ?? 0) / 568).toBeLessThanOrEqual(0.5);
  });

  for (const language of [null, "en-XA"] as const) {
    test.describe(`at 390 wide and 100 percent text in ${language ?? "English"}`, () => {
      test.use({ language });

      test("four buttons share one row", async ({ page, mapPage }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await mapPage.goto();
        await waitForStableLayout(page);
        await collapseCredits(mapPage);

        const tops = await mapPage.toolBar
          .getByRole("button")
          .evaluateAll((buttons) =>
            buttons.map((button) =>
              Math.round(button.getBoundingClientRect().top),
            ),
          );

        expect(
          tops,
          "Commands is in the search pill, not the bar",
        ).toHaveLength(4);
        expect(new Set(tops).size, "the buttons share one row").toBe(1);
      });
    });
  }
});

test.describe("the search pill keeps room for its box, and Commands is in the pill or the bar", () => {
  test.use({ fastCredits: true, reducedMotion: "reduce" });

  /** The least width, in pixels, that the box may keep: room for a few characters beside its buttons. */
  const MIN_BOX_WIDTH = 80;
  /** The size every button of the pill keeps at any text size, in pixels. */
  const MIN_TARGET = 44;

  for (const language of [null, "en-XA"] as const) {
    test.describe(language ?? "English", () => {
      test.use({ language });

      for (const viewport of NARROW_VIEWPORTS) {
        test(`at ${viewport.textPercent} percent text and ${viewport.width}x${viewport.height}, with text in the box`, async ({
          page,
          mapPage,
        }) => {
          await page.setViewportSize(viewport);
          await mapPage.goto();
          await page.evaluate((percent) => {
            document.documentElement.style.fontSize = `${percent}%`;
          }, viewport.textPercent);
          await waitForStableLayout(page);
          await collapseCredits(mapPage);
          await mapPage.searchInput.fill("Cape");

          // Where the chrome is too narrow for the pill's Commands button, the
          // bar carries it and the pill keeps its box.
          const inPill = await page
            .getByTestId("location-search-commands")
            .isVisible();
          await expect(mapPage.commandsButton).toBeVisible();
          expect(
            await mapPage.toolBar
              .getByRole("button", {
                name: mapPage.messages["chrome.bar.commands"],
              })
              .isVisible(),
            "Commands is in the pill or in the bar, not both",
          ).toBe(!inPill);
          const buttons = [
            page.getByTestId("location-search-clear"),
            ...(inPill ? [page.getByTestId("location-search-commands")] : []),
            mapPage.searchSubmit,
          ];
          const pill = await mapPage.searchLandmark.boundingBox();
          const box = await mapPage.searchInput.boundingBox();
          expect(pill).not.toBeNull();
          expect(
            box?.width ?? 0,
            "the box keeps a few characters",
          ).toBeGreaterThan(MIN_BOX_WIDTH);
          let previousRight = (box?.x ?? 0) + (box?.width ?? 0);
          for (const button of buttons) {
            await expect(button).toBeInViewport({ ratio: 1 });
            const found = await button.boundingBox();
            expect(found?.width ?? 0).toBeGreaterThanOrEqual(MIN_TARGET - 1);
            expect(found?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET - 1);
            expect(
              found?.x ?? 0,
              "the buttons follow the box without overlapping it or each other",
            ).toBeGreaterThanOrEqual(previousRight - 1);
            previousRight = (found?.x ?? 0) + (found?.width ?? 0);
          }
        });
      }
    });
  }
});

/** The words of a button's label that the page breaks in the middle, as a Range over each word is taller than one line. */
async function wordsSplit(button: Locator): Promise<string[]> {
  return button.evaluate((element) => {
    const label = element.querySelector("span");
    const node = [...(label?.childNodes ?? [])].find(
      (child) => child.nodeType === Node.TEXT_NODE,
    );
    if (label === null || node === undefined) {
      return ["(no label text)"];
    }
    const text = node.textContent ?? "";
    const lineHeight = Number.parseFloat(getComputedStyle(label).lineHeight);
    const split: string[] = [];
    for (const match of text.matchAll(/\S+/g)) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      if (range.getBoundingClientRect().height > lineHeight * 1.5) {
        split.push(match[0]);
      }
    }
    return split;
  });
}

test.describe("what a page puts in the palette, and what typing sends", () => {
  test.use({ fastCredits: true });

  test("shows a hostile title, detail and group title as literal text, and runs nothing", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto();
    await page.evaluate(() => {
      const markup = '<img src=x onerror="window.hostileRan = true">';
      const bidi = "‮evil‬";
      const map = document.querySelector("mapcairn-map") as unknown as {
        registerCommands(source: () => unknown[]): () => void;
      };
      map.registerCommands(() => [
        {
          id: "hostile",
          title: markup,
          detail: `${bidi}${markup}`,
          group: { id: "hostile", title: `${bidi}${markup}`, order: 9 },
          run: () => undefined,
        },
      ]);
    });
    await mapPage.commandsButton.click();
    const dialog = page.getByTestId("palette");
    await expect(dialog).toBeVisible();
    await page.getByTestId("palette-input").fill("img");

    // The page's command, and the Search row that every query adds.
    await expect(page.getByTestId("palette-option")).toHaveCount(2);
    const option = page
      .getByTestId("palette-option")
      .filter({ hasText: "onerror" });
    await expect(option).toHaveCount(1);
    // The title and the detail each sit in their own isolate, as text.
    await expect(option.locator("bdi")).toHaveText([
      '<img src=x onerror="window.hostileRan = true">',
      '‮evil‬<img src=x onerror="window.hostileRan = true">',
    ]);
    await expect(dialog.locator("img")).toHaveCount(0);
    await expect(dialog.getByRole("group").first()).toHaveAccessibleName(
      /onerror="window.hostileRan = true"/,
    );
    await page.waitForTimeout(300);
    expect(
      await page.evaluate(
        () => (window as unknown as { hostileRan?: boolean }).hostileRan,
      ),
    ).toBeUndefined();
  });

  test("sends no search request while a query is typed, until the Search row is chosen", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto();
    await mapPage.commandsButton.click();
    await expect(page.getByTestId("palette")).toBeVisible();
    const sent: string[] = [];
    page.on("request", (request) => {
      const url = request.url();
      if (
        GEOCODER_SEARCH_PATTERN.test(url) ||
        GEOCODER_REVERSE_PATTERN.test(url) ||
        SUGGESTION_PATTERN.test(url)
      ) {
        sent.push(url);
      }
    });

    await page.getByTestId("palette-input").pressSequentially("Cape Town");
    await expect(page.getByTestId("palette-option")).toHaveCount(1);
    // Past the palette's own settle time for a query.
    await page.waitForTimeout(1500);
    expect(sent).toEqual([]);

    const searched = page.waitForRequest(
      (request) =>
        GEOCODER_SEARCH_PATTERN.test(request.url()) ||
        SUGGESTION_PATTERN.test(request.url()),
    );
    await page.keyboard.press("Enter");
    await searched;
  });
});

test.describe("choosing the Search row", () => {
  test("hands the text to the search box, which takes focus and says what it found once", async ({
    page,
    mapPage,
  }) => {
    await scriptSearch(page, { noMatch: ["zzzz"] });
    await mapPage.goto();
    await mapPage.commandsButton.click();
    await expect(page.getByTestId("palette")).toBeVisible();

    await page.getByTestId("palette-input").pressSequentially("zzzz");
    await expect(page.getByTestId("palette-option")).toHaveCount(1);
    await expect(page.getByTestId("palette-empty")).toHaveCount(0);
    await page.keyboard.press("Enter");

    await expect(page.getByTestId("palette")).toBeHidden();
    await expect(mapPage.searchInput).toBeFocused();
    await expect(mapPage.searchInput).toHaveValue("zzzz");
    await expect(mapPage.searchPanel).toContainText(
      "Nothing matched that search.",
    );
    await expect
      .poll(async () =>
        (await mapPage.announcements()).filter((text) => text === "No results"),
      )
      .toHaveLength(1);
  });
});

test.describe("axe @a11y", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`the open palette passes in ${colorScheme} @a11y`, async ({
      page,
      mapPage,
    }) => {
      await page.emulateMedia({ colorScheme });
      await mapPage.goto();
      await mapPage.commandsButton.click();
      await expect(page.getByTestId("palette")).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});
