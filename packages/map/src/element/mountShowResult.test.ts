// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/** What a page can ask of a mounted map through its handle: show a search result as the search box does. */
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
    [
      "bounds with a bad corner",
      { centre: CENTRE, bounds: { ...REGION, north: 120 } },
      /bounds/,
    ],
    [
      "bounds that are not a box",
      { centre: CENTRE, bounds: { south: 1 } },
      /bounds/,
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

  it("does nothing after destroy()", async () => {
    const handle = await mounted();
    const before = handle.getView();
    handle.destroy();

    expect(() => handle.showResult({ centre: CENTRE })).not.toThrow();
    expect(handle.getView()).toEqual(before);
  });
});
