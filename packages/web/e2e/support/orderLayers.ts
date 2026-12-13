// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { crc32, deflateSync } from "node:zlib";
import type { LayerDefinition } from "@mapcairn/core";
import { expect, type Page } from "@playwright/test";
import type { MapPage } from "../pages/MapPage";

/*
 * Two opaque raster layers of one kind, each a different solid colour, so only
 * their order in the link can decide which one is seen. The production policy
 * only lets the page reach certain origins, so they borrow an allowed one and
 * the test answers it.
 */

const TILE_ORIGIN = "https://tiles.openfreemap.org/order";

/** The ids of the two layers. */
export const RED_ID = "order-red";
export const BLUE_ID = "order-blue";

const COLOURS: Readonly<Record<string, readonly [number, number, number]>> = {
  red: [213, 94, 0],
  blue: [0, 114, 178],
};

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const check = Buffer.alloc(4);
  check.writeUInt32BE(crc32(head));
  return Buffer.concat([length, head, check]);
}

/** A 1x1 PNG of one colour, which the engine stretches over the whole tile. */
function solidPng([red, green, blue]: readonly [number, number, number]) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.from([0, red, green, blue]))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function layer(key: string, id: string): LayerDefinition {
  return {
    id,
    name: `Sample ${key}`,
    description: `A solid ${key} overlay.`,
    group: "Order",
    attribution: [{ text: "Sample provider" }],
    controls: [],
    source: {
      kind: "tiles",
      tiles: `${TILE_ORIGIN}/${key}/{z}/{x}/{y}.png`,
      tileSize: 256,
      maxzoom: 12,
    },
  };
}

/** The two layers, red first. */
export const ORDER_LAYERS: readonly LayerDefinition[] = [
  layer("red", RED_ID),
  layer("blue", BLUE_ID),
];

/** Answers each layer's tiles with its own solid colour. */
export async function mockOrderTiles(page: Page): Promise<void> {
  await page.route(/tiles\.openfreemap\.org\/order\//, (route) => {
    const key = new URL(route.request().url()).pathname.split("/")[2] ?? "";
    return route.fulfill({
      status: 200,
      contentType: "image/png",
      headers: { "access-control-allow-origin": "*" },
      body: solidPng(COLOURS[key] ?? [0, 0, 0]),
    });
  });
}

/** The map at the centre of the sample data, which a link names. */
const AT_CENTRE = "map=7.00/30.00000/31.00000";

/** The side of the square of the map, in CSS pixels, that is compared. */
const PROBE = 64;

/**
 * Draws the centre of the map with the layers (and their control values) of
 * one link and returns a screenshot of a small square of it.
 */
export const centreShooter =
  (page: Page, mapPage: MapPage) =>
  async (layers: string): Promise<Buffer> => {
    await mapPage.goto(`#layers=${layers}&${AT_CENTRE}`);
    await expect
      .poll(() => mapPage.host.getAttribute("aria-busy"))
      .toBe("false");
    const box = await mapPage.host.boundingBox();
    if (!box) {
      throw new Error("The map has no box.");
    }
    return page.screenshot({
      animations: "disabled",
      clip: {
        x: box.x + box.width / 2 - PROBE / 2,
        y: box.y + box.height / 2 - PROBE / 2,
        width: PROBE,
        height: PROBE,
      },
    });
  };
