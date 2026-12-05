// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/** What a page can ask of a mounted map through its handle: show a search result as the search box does. */
import { boundsAroundPoint } from "@mapcairn/core";
import { afterEach, describe, expect, it } from "vitest";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import { MountMapError } from "./MountMapError";
import type { MapHandle } from "./types";

afterEach(destroyMounted);

const CENTRE = { lat: -33.9, lng: 18.4 };
/** A box of a few centimetres, which the test adapter (it has no size) fits past the closest zoom. */
const SMALL_BOX = {
  south: -33.900001,
  west: 18.399999,
  north: -33.899999,
  east: 18.400001,
};
/** A box of a whole region, which fits well below the closest zoom. */
const REGION = { south: -35, west: 16, north: -30, east: 24 };
const SEARCH_BOX_CLOSEST_ZOOM = 16;
const SEARCH_BOX_CENTRE_ZOOM = 14;

async function mounted(ready = true) {
  const handle: MapHandle = mountOn(container(), harness(), {});
  if (ready) {
    await drawn(handle);
  }
  return handle;
}

describe("showResult on the handle", () => {
  it("fits a result's extent, to no closer than the search box's closest zoom", async () => {
    const handle = await mounted();

    handle.showResult({ centre: CENTRE, bounds: SMALL_BOX });

    expect(handle.getView().zoom).toBe(SEARCH_BOX_CLOSEST_ZOOM);
    expect(handle.getView().center.lat).toBeCloseTo(-33.9, 5);
    expect(handle.getView().center.lng).toBeCloseTo(18.4, 5);
  });

  it("zooms out to the whole extent of a large result", async () => {
    const handle = await mounted();

    handle.showResult({ centre: CENTRE, bounds: REGION });

    expect(handle.getView().zoom).toBeLessThan(SEARCH_BOX_CENTRE_ZOOM);
    expect(handle.getView().center).toEqual({ lat: -32.5, lng: 20 });
  });

  it("moves to the centre of a result with no extent, at the search box's zoom", async () => {
    const handle = await mounted();

    handle.showResult({ centre: CENTRE });

    expect(handle.getView().zoom).toBe(SEARCH_BOX_CENTRE_ZOOM);
    expect(handle.getView().center).toEqual(CENTRE);
  });

  it("waits for the map to draw before it moves", async () => {
    const handle = await mounted(false);

    handle.showResult({ centre: CENTRE, bounds: SMALL_BOX });
    await drawn(handle);

    await expect
      .poll(() => handle.getView().zoom)
      .toBe(SEARCH_BOX_CLOSEST_ZOOM);
  });

  it.each([
    ["nothing", undefined, /result/],
    ["a centre outside the world", { centre: { lat: 91, lng: 0 } }, /centre/],
    ["a centre that is NaN", { centre: { lat: Number.NaN, lng: 0 } }, /centre/],
    [
      "bounds with a latitude outside the world",
      { centre: CENTRE, bounds: { ...REGION, north: 120 } },
      /result\.bounds\.north/,
    ],
    [
      "bounds with an infinite edge",
      { centre: CENTRE, bounds: { ...REGION, east: Number.POSITIVE_INFINITY } },
      /result\.bounds\.east/,
    ],
    [
      "bounds with a NaN edge",
      { centre: CENTRE, bounds: { ...REGION, south: Number.NaN } },
      /result\.bounds\.south/,
    ],
    [
      "bounds that are not a box",
      { centre: CENTRE, bounds: { south: 1 } },
      /result\.bounds\./,
    ],
    [
      "bounds that are null",
      { centre: CENTRE, bounds: null },
      /result\.bounds/,
    ],
    [
      "bounds with the south edge north of the north edge",
      { centre: CENTRE, bounds: { ...REGION, south: -30, north: -35 } },
      /south.*north/,
    ],
  ])(
    "refuses %s with a MountMapError and moves nothing",
    async (_name, result, message) => {
      const handle = await mounted();
      const before = handle.getView();

      expect(() => handle.showResult(result as never)).toThrow(MountMapError);
      expect(() => handle.showResult(result as never)).toThrow(message);
      expect(handle.getView()).toEqual(before);
    },
  );

  it("accepts a box across the antimeridian, whose west edge is east of its east edge", async () => {
    const handle = await mounted();

    expect(() =>
      handle.showResult({
        centre: CENTRE,
        bounds: { south: -20, west: 170, north: -10, east: -170 },
      }),
    ).not.toThrow();
  });

  it.each([
    ["east of it", { lat: -17, lng: 179.9995 }, 200],
    ["west of it", { lat: -17, lng: -179.9995 }, 200],
    ["around the world", { lat: 85, lng: 180 }, 20_000_000],
  ])(
    "accepts the box boundsAroundPoint writes across the antimeridian, %s",
    async (_name, centre, radius) => {
      const handle = await mounted();

      expect(() =>
        handle.showResult({
          centre,
          bounds: boundsAroundPoint(centre, radius),
        }),
      ).not.toThrow();
    },
  );

  it.each(["west", "east"])(
    "refuses a %s edge more than a turn past the antimeridian",
    async (edge) => {
      const handle = await mounted();

      expect(() =>
        handle.showResult({
          centre: CENTRE,
          bounds: { ...REGION, [edge]: edge === "west" ? -541 : 541 },
        }),
      ).toThrow(/from -540 to 540/);
    },
  );

  it.each([
    ["east", { ...REGION, west: 180, east: 540 }],
    ["west", { ...REGION, west: -540, east: -180 }],
  ])(
    "accepts a box as far as a turn past the antimeridian, %s",
    async (_name, bounds) => {
      const handle = await mounted();

      expect(() => handle.showResult({ centre: CENTRE, bounds })).not.toThrow();
    },
  );

  it.each([
    ["east of", { ...REGION, west: -540, east: 540 }],
    ["west of", { ...REGION, west: 540, east: -540 }],
  ])(
    "refuses a box whose east edge is more than the world %s its west edge",
    async (_name, bounds) => {
      const handle = await mounted();

      expect(() => handle.showResult({ centre: CENTRE, bounds })).toThrow(
        /no more than 360/,
      );
    },
  );

  it("does nothing after destroy()", async () => {
    const handle = await mounted();
    const before = handle.getView();
    handle.destroy();

    expect(() => handle.showResult({ centre: CENTRE })).not.toThrow();
    expect(handle.getView()).toEqual(before);
  });
});
