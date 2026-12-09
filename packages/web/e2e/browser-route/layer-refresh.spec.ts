// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, type Page, test } from "@playwright/test";
import { mockThirdPartyServices } from "../support/network";
import { ROUTES } from "./route";

/*
 * refreshLayer, setOverlay and clearOverlay on a page that loads the browser
 * bundle: refreshing one layer asks for that layer's tiles again and leaves
 * the other layer drawn and quiet, and clearing an overlay removes that
 * overlay and nothing else. The overlay is read from the screenshot, as a
 * person sees it. It adds no markup, so there is nothing for an accessibility
 * scan to read.
 */

/** The two raster layers the page offers, each on an origin of its own. */
const TILE_ORIGINS = {
  "layer-one": "https://tiles-one.test",
  "layer-two": "https://tiles-two.test",
} as const;

type LayerId = keyof typeof TILE_ORIGINS;

/** A 1x1 transparent PNG, answered for every tile. */
const TRANSPARENT_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

/** How many milliseconds a request count must hold still before it is read as settled. */
const QUIET_MS = 600;

/** The overlay's vermillion, as the lowest and highest each channel may be read at once it is antialiased. */
const VERMILLION = {
  red: [190, 230],
  green: [70, 120],
  blue: [0, 50],
} as const;

/** A line across the middle of the view the map opens on. */
const LINE = {
  type: "LineString",
  coordinates: [
    [-10, 0],
    [10, 0],
  ],
} as const;

interface BundleWindow extends Window {
  mountMap(element: HTMLElement, options: object): MapHandle;
  mapHandle?: MapHandle;
}

interface MapHandle {
  setLayerEnabled(id: string, enabled: boolean): void;
  refreshLayer(id: string): void;
  setOverlay(id: string, overlay: object): void;
  clearOverlay(id: string): void;
}

/** The raster layer a page offers: one tile URL, no controls. */
function tileLayer(id: LayerId) {
  return {
    id,
    name: id,
    description: "A test layer.",
    group: "Test",
    attribution: [{ text: "Test tiles" }],
    controls: [],
    source: {
      kind: "tiles",
      tiles: `${TILE_ORIGINS[id]}/{z}/{x}/{y}.png`,
      tileSize: 256,
      maxzoom: 4,
    },
  };
}

/** Counts every request for each layer's tiles, answering each with an empty tile. */
async function countTiles(page: Page): Promise<Record<LayerId, number>> {
  const counts: Record<LayerId, number> = { "layer-one": 0, "layer-two": 0 };
  for (const id of Object.keys(TILE_ORIGINS) as LayerId[]) {
    await page.route(`${TILE_ORIGINS[id]}/**`, (route) => {
      counts[id] += 1;
      return route.fulfill({
        status: 200,
        contentType: "image/png",
        body: TRANSPARENT_PNG,
      });
    });
  }
  return counts;
}

/** Opens the page and mounts a map with both layers on offer. */
async function mountWithLayers(page: Page): Promise<void> {
  await mockThirdPartyServices(page);
  await page.goto(ROUTES.function);
  await page.waitForFunction(
    () => (window as unknown as Partial<BundleWindow>).mountMap !== undefined,
  );
  await page.evaluate(
    (layers) => {
      const win = window as unknown as BundleWindow;
      win.mapHandle = win.mountMap(
        document.getElementById("map") as HTMLElement,
        {
          tools: ["layers"],
          layers,
          view: { center: { lat: 0, lng: 0 }, zoom: 2, bearing: 0 },
        },
      );
    },
    [tileLayer("layer-one"), tileLayer("layer-two")],
  );
  await page.locator("[data-map-host]").waitFor();
}

/** Calls a method of the handle the page holds. */
function call<K extends keyof MapHandle>(
  page: Page,
  method: K,
  ...args: Parameters<MapHandle[K]>
): Promise<void> {
  return page.evaluate(
    ({ name, values }) => {
      const handle = (window as unknown as BundleWindow)
        .mapHandle as unknown as Record<string, (...input: unknown[]) => void>;
      handle[name]?.(...values);
    },
    { name: method, values: args as unknown[] },
  );
}

/** Waits until the count stops changing for a short while, and returns it. */
async function settled(
  page: Page,
  counts: Record<LayerId, number>,
): Promise<Record<LayerId, number>> {
  let last = JSON.stringify(counts);
  for (;;) {
    await page.waitForTimeout(QUIET_MS);
    const now = JSON.stringify(counts);
    if (now === last) {
      return { ...counts };
    }
    last = now;
  }
}

/** How many pixels of a screenshot read as the overlay's vermillion. */
async function overlayPixels(page: Page): Promise<number> {
  const shot = (await page.screenshot()).toString("base64");
  return page.evaluate(
    async ({ data, range }) => {
      const image = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${data}`)).blob(),
      );
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext(
        "2d",
      ) as OffscreenCanvasRenderingContext2D;
      context.drawImage(image, 0, 0);
      const { data: pixels } = context.getImageData(
        0,
        0,
        image.width,
        image.height,
      );
      let found = 0;
      for (let at = 0; at < pixels.length; at += 4) {
        const inRange = (value: number, [low, high]: readonly number[]) =>
          value >= (low ?? 0) && value <= (high ?? 255);
        if (
          inRange(pixels[at] ?? 0, range.red) &&
          inRange(pixels[at + 1] ?? 0, range.green) &&
          inRange(pixels[at + 2] ?? 0, range.blue)
        ) {
          found += 1;
        }
      }
      return found;
    },
    { data: shot, range: VERMILLION },
  );
}

test.describe("refreshLayer on a page with the browser bundle", () => {
  test("asks for one layer's tiles again, and leaves the other layer alone", async ({
    page,
  }) => {
    const counts = await countTiles(page);
    await mountWithLayers(page);
    await call(page, "setLayerEnabled", "layer-one", true);
    await call(page, "setLayerEnabled", "layer-two", true);
    const before = await settled(page, counts);
    expect(before["layer-one"]).toBeGreaterThan(0);
    expect(before["layer-two"]).toBeGreaterThan(0);

    await call(page, "refreshLayer", "layer-one");

    await expect
      .poll(() => counts["layer-one"], { message: "the refreshed layer" })
      .toBeGreaterThan(before["layer-one"]);
    const after = await settled(page, counts);
    expect(after["layer-two"]).toBe(before["layer-two"]);
  });

  test("an id the map does not offer sends no request", async ({ page }) => {
    const counts = await countTiles(page);
    await mountWithLayers(page);
    await call(page, "setLayerEnabled", "layer-one", true);
    const before = await settled(page, counts);

    await call(page, "refreshLayer", "no-such-layer");

    expect(await settled(page, counts)).toEqual(before);
  });
});

test.describe("setOverlay and clearOverlay on a page with the browser bundle", () => {
  test("draw a shape and remove it, and leave a layer that is on drawn", async ({
    page,
  }) => {
    const counts = await countTiles(page);
    await mountWithLayers(page);
    await call(page, "setLayerEnabled", "layer-two", true);
    const before = await settled(page, counts);
    expect(await overlayPixels(page)).toBe(0);

    await call(page, "setOverlay", "edit", { geometries: [LINE] });
    await expect.poll(() => overlayPixels(page)).toBeGreaterThan(0);

    await call(page, "clearOverlay", "edit");
    await expect.poll(() => overlayPixels(page)).toBe(0);
    expect(await settled(page, counts)).toEqual(before);
  });
});
