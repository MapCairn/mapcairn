// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { BASEMAPS, getBasemap } from "@mapcairn/core";
import { tokenValues } from "@mapcairn/theme";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { axeViolations } from "./support/a11y";
import {
  BASEMAP_COLUMNS,
  BASEMAP_COUNT,
  BASEMAP_LAST_ROW_COUNT,
  BASEMAP_ROWS,
  DARK_BASEMAP_ID,
  DARK_BASEMAP_NAME,
  DEFAULT_VECTOR_BASEMAP_ID,
  DEFAULT_VECTOR_BASEMAP_NAME,
  FIORD_BASEMAP_ID,
  FIORD_BASEMAP_NAME,
  LIBERTY_BASEMAP_ID,
  LIBERTY_BASEMAP_NAME,
  OFFERED_BASEMAP_IDS,
  OTHER_VECTOR_BASEMAP_ID,
  OTHER_VECTOR_BASEMAP_NAME,
  RASTER_BASEMAP_CREDIT,
  RASTER_BASEMAP_ID,
  RASTER_BASEMAP_NAME,
  UNOFFERED_BASEMAP_IDS,
} from "./support/basemaps";
import { tabKey } from "./support/keys";
import {
  MAPLIBRE_WORKER_PATTERN,
  MINIMAL_VECTOR_STYLE,
  OTHER_VECTOR_STYLE_PATTERN,
  RASTER_TILE_PATTERN,
  SPRITE_PATTERN,
  STREETS_TILE_PATTERN,
  TRANSPARENT_PNG,
  VECTOR_STYLE_PATTERN,
} from "./support/network";
import { scriptBasemaps, seedStoredSettings } from "./support/services";
import { collapseCredits } from "./support/states";

const START = "#map=8.00/-33.90000/18.40000/30";

/** A `#rrggbb` colour as the `rgb(r, g, b)` text the browser computes for it. */
function hexToRgb(hex: string): string {
  const [red, green, blue] = [1, 3, 5].map((start) =>
    Number.parseInt(hex.slice(start, start + 2), 16),
  );
  return `rgb(${red}, ${green}, ${blue})`;
}

test.describe("basemaps", () => {
  test.use({ reducedMotion: "reduce" });

  test("the default vector basemap starts MapLibre and its worker", async ({
    page,
    mapPage,
  }) => {
    const workerStatuses: number[] = [];
    page.on("response", (response) => {
      if (MAPLIBRE_WORKER_PATTERN.test(response.url())) {
        workerStatuses.push(response.status());
      }
    });
    await mapPage.goto();

    await expect(mapPage.host).toHaveAttribute("data-map-host", "");
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
    expect(workerStatuses.length).toBeGreaterThan(0);
    expect(workerStatuses.every((status) => status === 200)).toBe(true);
    // MapLibre's own canvas semantics are removed: the host is the one "Map" region.
    await expect(
      page.getByRole("region", { name: "Map", exact: true }),
    ).toHaveCount(1);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  // The engine styles ship in the MapLibre adapter package and reach the page
  // through the host's own build. This fails if they stop reaching it: the
  // engine's container would then be transparent and its controls would show.
  for (const colorScheme of ["light", "dark"] as const) {
    test(`the engine's container takes the map background from the tokens, and none of its controls show, in a ${colorScheme} theme`, async ({
      page,
      mapPage,
    }) => {
      await page.emulateMedia({ colorScheme });
      await mapPage.goto();

      await expect(page.locator(".maplibregl-map")).toHaveCSS(
        "background-color",
        hexToRgb(tokenValues.themeValues[colorScheme].colour.mapBackground),
      );
      await expect(page.locator(".maplibregl-control-container")).toHaveCSS(
        "display",
        "none",
      );
      await expect(page.locator(".maplibregl-ctrl:visible")).toHaveCount(0);
    });
  }

  for (const colorScheme of ["light", "dark"] as const) {
    test(`the picker is a radio group that starts on the theme's default basemap in a ${colorScheme} theme`, async ({
      page,
      mapPage,
    }) => {
      await page.emulateMedia({ colorScheme });
      await mapPage.goto();
      await mapPage.openMapOptions();

      const radios = mapPage.basemapPicker.getByRole("radio");
      await expect(radios).toHaveCount(BASEMAP_COUNT);
      await expect(
        mapPage.basemapPicker.getByRole("radio", {
          name:
            colorScheme === "dark"
              ? FIORD_BASEMAP_NAME
              : DEFAULT_VECTOR_BASEMAP_NAME,
        }),
      ).toBeChecked();
      await expect(
        mapPage.sheet.getByRole("switch", { name: /match the map/i }),
      ).toHaveCount(0);

      await mapPage.chooseBasemap(OTHER_VECTOR_BASEMAP_NAME);
      await expect(
        mapPage.basemapPicker.getByRole("radio", {
          name: OTHER_VECTOR_BASEMAP_NAME,
        }),
      ).toBeChecked();
      await expect
        .poll(() => mapPage.announcements())
        .toContain(`Basemap changed to ${OTHER_VECTOR_BASEMAP_NAME}`);
      await expect
        .poll(() => mapPage.hashBasemap())
        .toBe(OTHER_VECTOR_BASEMAP_ID);
    });
  }

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 720 },
  ]) {
    test(`the picker lays its ${BASEMAP_COUNT} basemaps out in ${BASEMAP_COLUMNS} columns and ${BASEMAP_ROWS} rows, row by row, at ${viewport.width} by ${viewport.height}`, async ({
      page,
      mapPage,
    }) => {
      await page.setViewportSize(viewport);
      await mapPage.goto();
      await mapPage.openMapOptions();
      const tiles = mapPage.basemapPicker.locator("label");
      await expect(tiles).toHaveCount(BASEMAP_COUNT);
      await expect(tiles.last()).toBeVisible();
      const boxes = await tiles.evaluateAll((labels) =>
        labels.map((label) => {
          const { left, top } = label.getBoundingClientRect();
          return { left: Math.round(left), top: Math.round(top) };
        }),
      );
      expect(new Set(boxes.map((box) => box.left)).size).toBe(BASEMAP_COLUMNS);
      expect(new Set(boxes.map((box) => box.top)).size).toBe(BASEMAP_ROWS);
      // Row by row, left to right: the order the arrow keys follow.
      const firstRow = boxes.slice(0, BASEMAP_COLUMNS);
      expect(firstRow.map((box) => box.top)).toEqual(
        Array(BASEMAP_COLUMNS).fill(boxes[0]?.top),
      );
      // The last row fills the first columns, in the same places as the first.
      const lastRow = boxes.slice(BASEMAP_COLUMNS);
      expect(lastRow).toHaveLength(BASEMAP_LAST_ROW_COUNT);
      expect(lastRow.map((box) => box.left)).toEqual(
        firstRow.slice(0, BASEMAP_LAST_ROW_COUNT).map((box) => box.left),
      );
      expect(new Set(lastRow.map((box) => box.top)).size).toBe(1);
    });
  }

  test("arrow keys move through the six basemaps in picker order, in one tab stop", async ({
    page,
    mapPage,
    direction,
    browserName,
  }) => {
    await mapPage.goto();
    await mapPage.openMapOptions();
    const radios = mapPage.basemapPicker.getByRole("radio");
    await expect(radios).toHaveCount(BASEMAP_COUNT);
    await radios.first().focus();
    // A radio group moves along the reading direction, so the key that goes
    // to the next tile points the other way on a right-to-left page.
    const forward = direction === "rtl" ? "ArrowLeft" : "ArrowRight";
    const backward = direction === "rtl" ? "ArrowRight" : "ArrowLeft";
    for (let index = 1; index < BASEMAP_COUNT; index += 1) {
      await page.keyboard.press(forward);
      const radio = mapPage.basemapPicker
        .getByTestId(`basemap-option-${OFFERED_BASEMAP_IDS[index]}`)
        .getByRole("radio");
      await expect(radio).toBeChecked();
      await expect(radio).toBeFocused();
    }
    // The way back from the last tile reaches the one before it.
    await page.keyboard.press(backward);
    await expect(
      mapPage.basemapPicker
        .getByTestId(`basemap-option-${OFFERED_BASEMAP_IDS[BASEMAP_COUNT - 2]}`)
        .getByRole("radio"),
    ).toBeChecked();
    await page.keyboard.press(tabKey(browserName));
    // The Map shape control follows the basemaps in the same section.
    await expect(
      page
        .getByRole("radiogroup", { name: "Map shape" })
        .getByRole("radio", { name: "Flat" }),
    ).toBeFocused();
  });

  test("arrow keys wrap from the first basemap to the last and back", async ({
    page,
    mapPage,
    direction,
    browserName,
  }) => {
    test.skip(
      browserName === "webkit",
      "WebKit does not wrap a radio group's arrow keys.",
    );
    await mapPage.goto();
    await mapPage.openMapOptions();
    const radios = mapPage.basemapPicker.getByRole("radio");
    await expect(radios).toHaveCount(BASEMAP_COUNT);
    const option = (index: number) =>
      mapPage.basemapPicker
        .getByTestId(`basemap-option-${OFFERED_BASEMAP_IDS[index]}`)
        .getByRole("radio");
    const forward = direction === "rtl" ? "ArrowLeft" : "ArrowRight";
    const backward = direction === "rtl" ? "ArrowRight" : "ArrowLeft";
    await radios.first().focus();

    await page.keyboard.press(backward);
    await expect(option(BASEMAP_COUNT - 1)).toBeChecked();
    await page.keyboard.press(forward);
    await expect(option(0)).toBeChecked();
  });

  test("the picker lists the six basemaps in order, and Liberty and Fiord each load their own style and are kept in the link", async ({
    page,
    mapPage,
  }) => {
    const styles: string[] = [];
    page.on("request", (request) => {
      const match = /\/styles\/(\w+)$/.exec(request.url());
      if (match?.[1]) {
        styles.push(match[1]);
      }
    });
    await mapPage.goto(START);
    await mapPage.openMapOptions();
    const tiles = mapPage.basemapPicker.locator(
      "[data-testid^='basemap-option-']",
    );
    await expect(tiles).toHaveCount(BASEMAP_COUNT);
    expect(
      await tiles.evaluateAll((nodes) =>
        nodes.map((node) =>
          node.getAttribute("data-testid")?.replace("basemap-option-", ""),
        ),
      ),
    ).toEqual([...OFFERED_BASEMAP_IDS]);
    for (const [id, name] of [
      [LIBERTY_BASEMAP_ID, LIBERTY_BASEMAP_NAME],
      [FIORD_BASEMAP_ID, FIORD_BASEMAP_NAME],
    ] as const) {
      await mapPage.chooseBasemap(name);
      await expect.poll(() => mapPage.hashBasemap()).toBe(id);
      expect(styles).toContain(id);
      await expect
        .poll(() => mapPage.announcements())
        .toContain(`Basemap changed to ${name}`);
    }
  });

  for (const unoffered of UNOFFERED_BASEMAP_IDS) {
    test(`a saved ${unoffered}, which the site does not offer, opens on the default basemap`, async ({
      page,
      mapPage,
    }) => {
      await seedStoredSettings(page, { basemapId: unoffered });
      const styles: string[] = [];
      page.on("request", (request) => {
        const match = /\/styles\/(\w+)$/.exec(request.url());
        if (match?.[1]) {
          styles.push(match[1]);
        }
      });
      await mapPage.goto();
      expect(styles).toEqual([DEFAULT_VECTOR_BASEMAP_ID]);
      await mapPage.openMapOptions();
      await expect(
        mapPage.basemapPicker.getByRole("radio", {
          name: DEFAULT_VECTOR_BASEMAP_NAME,
        }),
      ).toBeChecked();
    });
  }

  for (const [id, name] of [
    [LIBERTY_BASEMAP_ID, LIBERTY_BASEMAP_NAME],
    [FIORD_BASEMAP_ID, FIORD_BASEMAP_NAME],
  ] as const) {
    test(`a saved ${name} opens on ${name}`, async ({ page, mapPage }) => {
      await seedStoredSettings(page, { basemapId: id });
      const styles: string[] = [];
      page.on("request", (request) => {
        const match = /\/styles\/(\w+)$/.exec(request.url());
        if (match?.[1]) {
          styles.push(match[1]);
        }
      });
      await mapPage.goto();
      expect(styles).toEqual([id]);
      await mapPage.openMapOptions();
      await expect(mapPage.basemapPicker.getByRole("radio")).toHaveCount(
        BASEMAP_COUNT,
      );
      await expect(
        mapPage.basemapPicker.getByRole("radio", { name }),
      ).toBeChecked();
    });
  }

  test("a host that offers the SDK's whole list shows every basemap as a plain tile and requests no preview, because the SDK names none", async ({
    page,
    mapPage,
  }) => {
    const previews: string[] = [];
    page.on("request", (request) => {
      if (/\/basemaps\/[\w-]+\.jpg/.test(request.url())) {
        previews.push(request.url());
      }
    });
    await scriptBasemaps(page, BASEMAPS);
    await mapPage.goto();
    await mapPage.openMapOptions();
    await expect(mapPage.basemapPicker.getByRole("radio")).toHaveCount(
      BASEMAPS.length,
    );
    await expect(mapPage.basemapPicker.locator("img")).toHaveCount(0);
    for (const { id } of BASEMAPS) {
      const tile = mapPage.basemapPicker.getByTestId(`basemap-option-${id}`);
      await expect(tile.getByTestId(`basemap-swatch-${id}`)).toBeVisible();
    }
    expect(previews).toEqual([]);
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`a preview that fails to load gives way to the basemap's swatch, in a ${colorScheme} theme`, async ({
      page,
      mapPage,
    }) => {
      await page.route(`**/basemaps/${DARK_BASEMAP_ID}.jpg`, (route) =>
        route.fulfill({ status: 404 }),
      );
      await page.emulateMedia({ colorScheme });
      await mapPage.goto();
      await mapPage.openMapOptions();
      await mapPage.chooseBasemap(DARK_BASEMAP_NAME);

      const tile = mapPage.basemapPicker.getByTestId(
        `basemap-option-${DARK_BASEMAP_ID}`,
      );
      const swatch = tile.getByTestId(`basemap-swatch-${DARK_BASEMAP_ID}`);
      await expect(swatch).toBeVisible();
      await expect(tile.locator("img")).toHaveCount(0);
      await expect(swatch).toHaveCSS(
        "background-color",
        hexToRgb(getBasemap(DARK_BASEMAP_ID)?.swatch ?? ""),
      );
      await expect(
        tile.getByTestId(`basemap-selected-${DARK_BASEMAP_ID}`),
      ).toBeVisible();
      // A tile whose preview loaded keeps its image.
      await expect(
        mapPage.basemapPicker
          .getByTestId(`basemap-option-${OTHER_VECTOR_BASEMAP_ID}`)
          .locator("img"),
      ).toHaveCount(1);
    });

    test(`has no axe violation with a selected basemap whose preview failed, in a ${colorScheme} theme @a11y`, async ({
      page,
      mapPage,
    }) => {
      await page.route(`**/basemaps/${DARK_BASEMAP_ID}.jpg`, (route) =>
        route.fulfill({ status: 404 }),
      );
      await page.emulateMedia({ colorScheme });
      await mapPage.goto(`#basemap=${DARK_BASEMAP_ID}`);
      await mapPage.openMapOptions();
      const swatch = mapPage.basemapPicker.getByTestId(
        `basemap-swatch-${DARK_BASEMAP_ID}`,
      );
      // Previews load lazily, and the layers come first, so bring the tile into
      // view before it is judged: it shows its swatch once its preview fails.
      await mapPage.basemapPicker
        .getByTestId(`basemap-option-${DARK_BASEMAP_ID}`)
        .scrollIntoViewIfNeeded();
      await expect(swatch).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  // Light chrome over Fiord, and dark chrome over Bright, happen when a visitor
  // picks a basemap that is not their theme's default.
  for (const colorScheme of ["light", "dark"] as const) {
    for (const [basemapId, name] of [
      [DEFAULT_VECTOR_BASEMAP_ID, DEFAULT_VECTOR_BASEMAP_NAME],
      [FIORD_BASEMAP_ID, FIORD_BASEMAP_NAME],
    ] as const) {
      test(`has no axe violation over ${name} in a ${colorScheme} theme, with the sheet and the credits open @a11y`, async ({
        page,
        mapPage,
        browserName,
      }) => {
        test.skip(
          browserName === "firefox",
          "Firefox's content process crashes (signal 11) when an axe scan runs with the options sheet open and the credits are opened after it (#1526).",
        );
        await page.emulateMedia({ colorScheme });
        await seedStoredSettings(page, { basemapId });
        await mapPage.goto();
        await collapseCredits(mapPage);
        await mapPage.openMapOptions();
        await expect(
          mapPage.basemapPicker.getByRole("radio", { name, exact: true }),
        ).toBeChecked();
        expect(await axeViolations(page)).toEqual([]);
        await mapPage.creditsButton.click();
        await expect(mapPage.creditsRegion.getByRole("link")).toHaveText([
          "© OpenStreetMap contributors",
          "OpenFreeMap",
          "OpenMapTiles",
          "MapLibre",
          "About MapCairn",
        ]);
        expect(await axeViolations(page)).toEqual([]);
      });
    }
  }

  test("Dark is chosen from the picker, loads its own OpenFreeMap style, is saved, leaves Save image on, and a linked dark opens on it", async ({
    page,
    mapPage,
  }) => {
    const styles: string[] = [];
    page.on("request", (request) => {
      const match = /\/styles\/(\w+)$/.exec(request.url());
      if (match?.[1]) {
        styles.push(match[1]);
      }
    });
    await mapPage.goto(START);
    await mapPage.openMapOptions();
    await expect(
      mapPage.basemapPicker.getByRole("radio", { name: DARK_BASEMAP_NAME }),
    ).not.toBeChecked();
    await expect(
      page.getByTestId(`basemap-option-${DARK_BASEMAP_ID}`).locator("img"),
    ).toHaveCount(1);
    await mapPage.chooseBasemap(DARK_BASEMAP_NAME);
    await expect.poll(() => mapPage.hashBasemap()).toBe(DARK_BASEMAP_ID);
    expect(styles).toContain(DARK_BASEMAP_ID);
    await expect(page.getByTestId("save-image-button")).not.toHaveAttribute(
      "aria-disabled",
      "true",
    );

    await page.evaluate(() => {
      history.replaceState(null, "", `${location.pathname}${location.search}`);
    });
    await page.reload();
    await mapPage.waitForMap();
    await mapPage.openMapOptions();
    await expect(
      mapPage.basemapPicker.getByRole("radio", { name: DARK_BASEMAP_NAME }),
    ).toBeChecked();

    await mapPage.goto(`#basemap=${DARK_BASEMAP_ID}`);
    await mapPage.openMapOptions();
    await expect(
      mapPage.basemapPicker.getByRole("radio", { name: DARK_BASEMAP_NAME }),
    ).toBeChecked();
  });

  test("switching between the raster and vector styles keeps the map, the view and the bearing", async ({
    page,
    mapPage,
  }) => {
    const styleRequests: string[] = [];
    page.on("request", (request) => {
      if (VECTOR_STYLE_PATTERN.test(request.url())) {
        styleRequests.push(request.url());
      }
    });
    await mapPage.goto(START);
    const canvas = page.locator("canvas.maplibregl-canvas");
    // Mark the canvas, so a remounted engine (a new canvas) would show.
    await canvas.evaluate((element) => {
      element.dataset.testOriginal = "yes";
    });
    await mapPage.openMapOptions();

    const tileRequest = page.waitForRequest(RASTER_TILE_PATTERN);
    await mapPage.chooseBasemap(RASTER_BASEMAP_NAME);
    await tileRequest;
    await mapPage.waitForMap();
    await expect(canvas).toHaveCount(1);
    await expect(canvas).toHaveAttribute("data-test-original", "yes");
    await expect(mapPage.host).toHaveAttribute("data-zoom", "8.00");
    await expect
      .poll(() => mapPage.announcements())
      .toContain(`Basemap changed to ${RASTER_BASEMAP_NAME}`);
    let view = await mapPage.hashView();
    expect(view?.lat).toBeCloseTo(-33.9, 3);
    expect(view?.lng).toBeCloseTo(18.4, 3);
    expect(view?.bearing).toBe(30);
    await expect(mapPage.compassButton).toBeVisible();
    // The sheet stays put while the basemap underneath changes.
    await expect(mapPage.sheet).toHaveAttribute("data-state", "open");

    await mapPage.chooseBasemap(OTHER_VECTOR_BASEMAP_NAME);
    await mapPage.waitForMap();
    await expect(canvas).toHaveAttribute("data-test-original", "yes");
    await expect(mapPage.host).toHaveAttribute("data-zoom", "8.00");
    view = await mapPage.hashView();
    expect(view?.lat).toBeCloseTo(-33.9, 3);
    expect(view?.lng).toBeCloseTo(18.4, 3);
    expect(view?.bearing).toBe(30);
    expect(
      styleRequests.some((url) =>
        url.endsWith(`/styles/${OTHER_VECTOR_BASEMAP_ID}`),
      ),
    ).toBe(true);
  });

  test("the raster basemap zooms to OpenStreetMap's deepest tile level and no further", async ({
    mapPage,
  }) => {
    await mapPage.goto(
      `#map=18.00/-33.90000/18.40000&basemap=${RASTER_BASEMAP_ID}`,
    );
    await mapPage.focusMap();
    await mapPage.page.keyboard.press("+");
    await expect(mapPage.host).toHaveAttribute("data-zoom", "19.00");
    await mapPage.page.keyboard.press("+");
    await mapPage.waitForMap();
    await expect(mapPage.host).toHaveAttribute("data-zoom", "19.00");
  });

  test.describe("credits", () => {
    test.use({ fastCredits: true });

    test("the credits follow the basemap and name MapLibre", async ({
      mapPage,
    }) => {
      await mapPage.goto(`#basemap=${RASTER_BASEMAP_ID}`);
      await collapseCredits(mapPage);
      await mapPage.creditsButton.click();
      await expect(mapPage.creditsRegion.getByRole("link")).toHaveText([
        RASTER_BASEMAP_CREDIT,
        "MapLibre",
        "About MapCairn",
      ]);
      await mapPage.page.keyboard.press("Escape");

      await mapPage.goto(`#basemap=${DEFAULT_VECTOR_BASEMAP_ID}`);
      await collapseCredits(mapPage);
      await mapPage.creditsButton.click();
      await expect(mapPage.creditsRegion.getByRole("link")).toHaveText([
        "© OpenStreetMap contributors",
        "OpenFreeMap",
        "OpenMapTiles",
        "MapLibre",
        "About MapCairn",
      ]);

      await mapPage.goto(`#basemap=${DARK_BASEMAP_ID}`);
      await collapseCredits(mapPage);
      await mapPage.creditsButton.click();
      await expect(mapPage.creditsRegion.getByRole("link")).toHaveText([
        "© OpenStreetMap contributors",
        "OpenFreeMap",
        "OpenMapTiles",
        "MapLibre",
        "About MapCairn",
      ]);
    });
  });

  test("the raster tiles load under the production content security policy", async ({
    page,
    mapPage,
  }) => {
    await page.addInitScript(() => {
      const violations: string[] = [];
      Object.assign(window, { __cspViolations: violations });
      document.addEventListener("securitypolicyviolation", (event) => {
        violations.push(`${event.effectiveDirective} ${event.blockedURI}`);
      });
    });
    const tile = page.waitForResponse(RASTER_TILE_PATTERN);
    const response = await page.goto(`/map#basemap=${RASTER_BASEMAP_ID}`);
    // The preview must send the policy, or this test would prove nothing.
    const policy = (await response?.allHeaders())?.["content-security-policy"];
    expect(policy).toContain("tile.openstreetmap.org");
    await mapPage.waitForMap();
    await tile;
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { __cspViolations: string[] }).__cspViolations,
      ),
    ).toEqual([]);
  });

  test("without WebGL a plain message replaces the map", async ({
    page,
    mapPage,
  }) => {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (/webgl/i.test(type)) {
          return null;
        }
        return (getContext as (...args: unknown[]) => unknown).call(
          this,
          type,
          ...rest,
        );
      } as typeof getContext;
    });
    await page.goto("/map");

    const message = page.getByTestId("webgl-unavailable");
    await expect(message).toContainText(
      "MapCairn needs WebGL to draw the map.",
    );
    await expect(message).toContainText("Try another browser");
    await expect(message).toContainText("hardware acceleration");
    await expect(mapPage.region).toContainText(
      "MapCairn needs WebGL to draw the map.",
    );
    await expect(mapPage.host).toHaveAttribute("data-state", "error");
    await expect
      .poll(() => mapPage.announcements())
      .toContainEqual(
        expect.stringContaining("MapCairn needs WebGL to draw the map."),
      );
    await expect(page.getByTestId("engine-error")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Reload" })).toHaveCount(0);
    // The rest of the app still works: the map options open.
    await mapPage.openMapOptions();
    await expect(mapPage.sheet).toHaveAttribute("data-state", "open");
  });

  test("a sprite that cannot load does not stop the map starting", async ({
    page,
    mapPage,
  }) => {
    const spriteRequests: string[] = [];
    await page.route(SPRITE_PATTERN, (route) => {
      spriteRequests.push(route.request().url());
      return route.fulfill({ status: 404, body: "" });
    });
    await page.route(VECTOR_STYLE_PATTERN, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...MINIMAL_VECTOR_STYLE,
          sprite: "https://tiles.openfreemap.org/sprites/missing",
        }),
      }),
    );
    await mapPage.goto();
    expect(spriteRequests.length).toBeGreaterThan(0);
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(1);
    await expect(mapPage.host).not.toHaveAttribute("data-state", "error");
    await expect(page.getByTestId("engine-error")).toHaveCount(0);
  });

  test.describe("a basemap whose provider is down", () => {
    /** The style of the default basemap, which the map goes back to. */
    const DEFAULT_STYLE_PATTERN = new RegExp(
      `tiles\\.openfreemap\\.org/styles/${DEFAULT_VECTOR_BASEMAP_ID}$`,
    );
    const streetsRadio = (mapPage: MapPage) =>
      mapPage.basemapPicker.getByRole("radio", { name: /^Streets/ });

    test("goes back to the previous basemap, says so, and marks the tile until Try again", async ({
      page,
      mapPage,
    }) => {
      await page.route(STREETS_TILE_PATTERN, (route) => route.abort("failed"));
      await mapPage.goto(START);
      const canvas = page.locator("canvas.maplibregl-canvas");
      await canvas.evaluate((element) => {
        element.dataset.testOriginal = "yes";
      });
      await mapPage.openMapOptions();
      const redrawn = page.waitForRequest(DEFAULT_STYLE_PATTERN);
      // Streets is down, so the map may take the choice back before a check
      // that it is selected could run; the banner and the marked tile below
      // show that it was chosen.
      await mapPage.pressBasemapTile(RASTER_BASEMAP_NAME);
      await mapPage.sheetClose.click();

      const banner = page.getByTestId("basemap-error");
      await expect(banner).toContainText(
        "Streets is not available right now.",
        { timeout: 20_000 },
      );
      await expect(
        banner.getByRole("button", { name: "Use previous basemap" }),
      ).toBeVisible();
      await redrawn;
      await expect(mapPage.host).not.toHaveAttribute("data-state", "error");
      // The same engine draws the previous basemap.
      await expect(canvas).toHaveAttribute("data-test-original", "yes");
      await mapPage.waitForMap();
      await expect(page.getByTestId("tile-error")).toHaveCount(0);
      // A basemap that turned out to be down is not kept as the choice.
      await expect
        .poll(() => mapPage.hashBasemap())
        .toBe(DEFAULT_VECTOR_BASEMAP_ID);

      await mapPage.openMapOptions();
      await expect(streetsRadio(mapPage)).toBeDisabled();
      await expect(
        page.getByTestId(`basemap-unavailable-note-${RASTER_BASEMAP_ID}`),
      ).toHaveText("Not available right now");

      await banner
        .getByRole("button", { name: "Use previous basemap" })
        .click();
      await expect(banner).toHaveCount(0);
      const bright = mapPage.basemapPicker.getByRole("radio", {
        name: DEFAULT_VECTOR_BASEMAP_NAME,
      });
      await expect(bright).toBeChecked();

      await page.getByRole("button", { name: "Try again" }).click();
      await expect(streetsRadio(mapPage)).toBeEnabled();
      await expect(
        page.getByTestId(`basemap-unavailable-note-${RASTER_BASEMAP_ID}`),
      ).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(
        0,
      );
      await expect(bright).toBeFocused();
    });

    test("is found at start-up, when a link opens on it", async ({
      page,
      mapPage,
    }) => {
      await page.route(STREETS_TILE_PATTERN, (route) => route.abort("failed"));
      // Starting on Streets, the map asks for the default's style only when
      // it falls back to it.
      const fellBack = page.waitForRequest(DEFAULT_STYLE_PATTERN);
      await mapPage.goto(`#basemap=${RASTER_BASEMAP_ID}`);

      const banner = page.getByTestId("basemap-error");
      await expect(banner).toContainText(
        "Streets is not available right now.",
        { timeout: 20_000 },
      );
      await fellBack;
      await expect(page.getByTestId("tile-error")).toHaveCount(0);
      await mapPage.waitForMap();
      await expect(mapPage.host).not.toHaveAttribute("data-state", "error");

      await banner
        .getByRole("button", { name: "Use previous basemap" })
        .click();
      await expect(banner).toHaveCount(0);
      await expect
        .poll(() => mapPage.hashBasemap())
        .toBe(DEFAULT_VECTOR_BASEMAP_ID);
      await mapPage.openMapOptions();
      await expect(
        mapPage.basemapPicker.getByRole("radio", {
          name: DEFAULT_VECTOR_BASEMAP_NAME,
        }),
      ).toBeChecked();
      await expect(streetsRadio(mapPage)).toBeDisabled();
    });

    test("is not reported when only some of its tiles fail", async ({
      page,
      mapPage,
    }) => {
      let requests = 0;
      await page.route(STREETS_TILE_PATTERN, (route) => {
        requests += 1;
        return requests === 2
          ? route.abort("failed")
          : route.fulfill({
              status: 200,
              contentType: "image/png",
              body: TRANSPARENT_PNG,
            });
      });
      await mapPage.goto(START);
      await mapPage.openMapOptions();
      await mapPage.chooseBasemap(RASTER_BASEMAP_NAME);
      await mapPage.sheetClose.click();
      await expect.poll(() => mapPage.hashBasemap()).toBe(RASTER_BASEMAP_ID);
      await mapPage.waitForMap();
      expect(requests).toBeGreaterThan(2);
      await expect(page.getByTestId("basemap-error")).toHaveCount(0);
      await mapPage.openMapOptions();
      await expect(streetsRadio(mapPage)).toBeEnabled();
    });
  });

  test("a basemap whose style cannot load keeps the previous one, and is not saved", async ({
    page,
    mapPage,
  }) => {
    await mapPage.goto();
    await page.route(OTHER_VECTOR_STYLE_PATTERN, (route) =>
      route.fulfill({ status: 404, body: "" }),
    );
    const canvas = page.locator("canvas.maplibregl-canvas");
    await canvas.evaluate((element) => {
      element.dataset.testOriginal = "yes";
    });
    await mapPage.openMapOptions();
    await mapPage.chooseBasemap(OTHER_VECTOR_BASEMAP_NAME);
    // The banners ride above a sheet at peek or half and hide at full; close
    // it so the banner is on screen in every layout.
    await mapPage.sheetClose.click();

    const banner = page.getByTestId("basemap-error");
    await expect(banner).toContainText("That basemap could not be loaded.", {
      timeout: 20_000,
    });
    await expect(banner.getByRole("button", { name: "Reload" })).toHaveCount(0);
    await expect(page.getByTestId("engine-error")).toHaveCount(0);
    await expect(mapPage.host).not.toHaveAttribute("data-state", "error");
    // The same engine goes on drawing the previous basemap.
    await expect(canvas).toHaveAttribute("data-test-original", "yes");
    await mapPage.waitForMap();
    expect(await mapPage.hashBasemap()).not.toBe(OTHER_VECTOR_BASEMAP_ID);

    await banner.getByRole("button", { name: "Use previous basemap" }).click();
    await expect(banner).toHaveCount(0);
    await mapPage.openMapOptions();
    await expect(
      mapPage.basemapPicker.getByRole("radio", {
        name: DEFAULT_VECTOR_BASEMAP_NAME,
      }),
    ).toBeChecked();

    // A reload starts from the basemap that worked, not the one that failed.
    await page.reload();
    await mapPage.waitForMap();
    await expect(page.getByTestId("engine-error")).toHaveCount(0);
    await expect(page.getByTestId("basemap-error")).toHaveCount(0);
    await mapPage.openMapOptions();
    await expect(
      mapPage.basemapPicker.getByRole("radio", {
        name: DEFAULT_VECTOR_BASEMAP_NAME,
      }),
    ).toBeChecked();
  });

  test("a basemap some of whose tiles cannot load says so and offers Try again", async ({
    page,
  }) => {
    // One tile loads, so the provider is up and the rest are ordinary tile
    // errors. When every tile fails the basemap is reported as unavailable
    // instead (see "a basemap whose provider is down").
    let requests = 0;
    await page.route(RASTER_TILE_PATTERN, (route) => {
      requests += 1;
      return requests === 1
        ? route.fulfill({
            status: 200,
            contentType: "image/png",
            body: TRANSPARENT_PNG,
          })
        : route.fulfill({ status: 503, body: "" });
    });
    await page.goto(`/map#basemap=${RASTER_BASEMAP_ID}`);
    const banner = page.getByTestId("tile-error");
    await expect(banner).toContainText(
      "Some of the map could not load. Check your connection.",
      { timeout: 20_000 },
    );
    await expect(
      banner.getByRole("button", { name: "Try again" }),
    ).toBeVisible();
    await expect(page.getByTestId("basemap-error")).toHaveCount(0);
  });

  test.describe("a tile-error banner that goes away", () => {
    /** One tile loads and the rest fail, until `heal` is called. */
    async function failSomeTiles(page: Page) {
      let requests = 0;
      let healed = false;
      await page.route(RASTER_TILE_PATTERN, (route) => {
        requests += 1;
        return requests === 1 || healed
          ? route.fulfill({
              status: 200,
              contentType: "image/png",
              body: TRANSPARENT_PNG,
            })
          : route.fulfill({ status: 503, body: "" });
      });
      return {
        heal: () => {
          healed = true;
        },
      };
    }

    test("returns focus to the control it came from after Try again, from the keyboard", async ({
      page,
      mapPage,
    }) => {
      const tiles = await failSomeTiles(page);
      await page.goto(`/map#basemap=${RASTER_BASEMAP_ID}`);
      const banner = page.getByTestId("tile-error");
      await expect(banner).toBeVisible({ timeout: 20_000 });
      await mapPage.searchInput.focus();
      await banner.getByRole("button", { name: "Try again" }).focus();
      tiles.heal();
      await page.keyboard.press("Enter");
      await expect(banner).toHaveCount(0, { timeout: 20_000 });
      await expect(mapPage.searchInput).toBeFocused();
    });

    test("returns focus to the control it came from after Dismiss, from the keyboard @a11y", async ({
      page,
      mapPage,
    }) => {
      await failSomeTiles(page);
      await page.goto(`/map#basemap=${RASTER_BASEMAP_ID}`);
      const banner = page.getByTestId("tile-error");
      await expect(banner).toBeVisible({ timeout: 20_000 });
      const search = mapPage.searchInput;
      await search.focus();
      await banner.getByRole("button", { name: "Dismiss" }).focus();
      expect(await axeViolations(page)).toEqual([]);
      await page.keyboard.press("Enter");
      await expect(banner).toHaveCount(0);
      await expect(search).toBeFocused();
      expect(await axeViolations(page)).toEqual([]);
    });

    test("returns focus to the control before it after Dismiss, reached by walking the Tab order", async ({
      page,
      mapPage,
      browserName,
    }) => {
      await failSomeTiles(page);
      await page.goto(`/map#basemap=${RASTER_BASEMAP_ID}`);
      const banner = page.getByTestId("tile-error");
      await expect(banner).toBeVisible({ timeout: 20_000 });
      await mapPage.searchInput.focus();
      const insideBanner = () =>
        banner.evaluate((node) => node.contains(document.activeElement));
      const dismissFocused = () =>
        page.evaluate(
          () =>
            document.activeElement?.getAttribute("aria-label") === "Dismiss",
        );
      const maxTabs = 80;
      let before = await page.evaluateHandle(() => document.activeElement);
      for (let i = 0; i < maxTabs && !(await insideBanner()); i += 1) {
        before = await page.evaluateHandle(() => document.activeElement);
        await page.keyboard.press(tabKey(browserName));
      }
      expect(await insideBanner()).toBe(true);
      for (let i = 0; i < maxTabs && !(await dismissFocused()); i += 1) {
        await page.keyboard.press(tabKey(browserName));
      }
      expect(await dismissFocused()).toBe(true);
      await page.keyboard.press("Enter");
      await expect(banner).toHaveCount(0);
      expect(
        await page.evaluate(
          (element) => document.activeElement === element,
          before,
        ),
      ).toBe(true);
    });

    test("puts focus on the map when it did not come from a control", async ({
      page,
      mapPage,
    }) => {
      await failSomeTiles(page);
      await page.goto(`/map#basemap=${RASTER_BASEMAP_ID}`);
      const banner = page.getByTestId("tile-error");
      await expect(banner).toBeVisible({ timeout: 20_000 });
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      });
      await banner.getByRole("button", { name: "Dismiss" }).focus();
      await page.keyboard.press("Space");
      await expect(banner).toHaveCount(0);
      await expect(mapPage.region).toBeFocused();
    });
  });
});
