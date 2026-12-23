// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LatLng, PixelPoint } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { placeAt, type RevealGeometry, type RevealMap } from "../layers/reveal";
import { createPinReveal } from "./pinReveal";

const PHONE: RevealGeometry = {
  layout: "sheet",
  viewport: { width: 400, height: 800 },
  panelEdge: null,
};
const PIN: LatLng = { lat: 0, lng: 0 };

/**
 * A map, ten pixels to a degree, whose world is a disc round the middle of the
 * phone, as a globe zoomed far out is: a pixel off it answers with the place at
 * its edge.
 */
function discMap(radius: number) {
  const middle = { x: 200, y: 400 };
  const onDisc = ({ x, y }: PixelPoint) => {
    const far = Math.hypot(x - middle.x, y - middle.y);
    const scale = far > radius ? radius / far : 1;
    return {
      x: middle.x + (x - middle.x) * scale,
      y: middle.y + (y - middle.y) * scale,
    };
  };
  const panBy = vi.fn();
  const map = {
    project: ({ lat, lng }: LatLng) => ({
      x: middle.x + lng * 10,
      y: middle.y - lat * 10,
    }),
    unproject: (point: PixelPoint) => {
      const { x, y } = onDisc(point);
      return { lat: (middle.y - y) / 10, lng: (x - middle.x) / 10 };
    },
    getView: () => ({ center: PIN, zoom: 0, bearing: 0 }),
    panBy,
  } as unknown as RevealMap;
  return { map, panBy };
}

/**
 * A flat map, ten pixels to a degree, centered just west of the antimeridian. As
 * the port's, `project` takes the copy of the world a longitude names and
 * `unproject` answers within [-180, 180).
 */
function antimeridianMap() {
  const center = 179.9;
  const panBy = vi.fn();
  const map = {
    project: ({ lat, lng }: LatLng) => ({
      x: 200 + (lng - center) * 10,
      y: 400 - lat * 10,
    }),
    unproject: ({ x, y }: PixelPoint) => {
      const lng = center + (x - 200) / 10;
      return { lat: (400 - y) / 10, lng: ((lng + 540) % 360) - 180 };
    },
    getView: () => ({ center: { lat: 0, lng: center }, zoom: 4, bearing: 0 }),
    panBy,
  } as unknown as RevealMap;
  return { map, panBy };
}

describe("placeAt", () => {
  it("is the place under a pixel of the world", () => {
    expect(placeAt(discMap(300).map, { x: 200, y: 200 })).toEqual({
      lat: 20,
      lng: 0,
    });
  });

  it("is nothing under a pixel beside the world", () => {
    expect(placeAt(discMap(150).map, { x: 200, y: 200 })).toBeNull();
  });

  it("is the place under a pixel across the antimeridian from the view", () => {
    const place = placeAt(antimeridianMap().map, { x: 300, y: 200 });

    expect(place?.lng).toBeCloseTo(-170.1);
    expect(place?.lat).toBe(20);
  });
});

describe("createPinReveal", () => {
  const reveal = (map: RevealMap, pin = PIN) =>
    createPinReveal()({ request: 1, pin, map, geometry: PHONE });

  it("pans the short way to a pin across the antimeridian", () => {
    const { map, panBy } = antimeridianMap();

    reveal(map, { lat: -20, lng: -179.1 });

    const [dx, dy] = panBy.mock.calls[0] ?? [];
    expect(dx).toBeCloseTo(10);
    expect(dy).toBe(400);
  });

  it("pans a pin under the sheet to the middle of what is free", () => {
    const { map, panBy } = discMap(300);

    reveal(map);

    expect(panBy).toHaveBeenCalledWith(0, 200);
  });

  it.each([
    ["the left", { lat: 20, lng: -19 }],
    ["the right", { lat: 20, lng: 19 }],
    ["the top", { lat: 39, lng: 0 }],
  ])("leaves a pin by %s edge, which nothing covers", (_edge, pin) => {
    const { map, panBy } = discMap(1000);

    reveal(map, pin);

    expect(panBy).not.toHaveBeenCalled();
  });

  it("pans a pin just clear of the sheet, inside the room kept from it", () => {
    const { map, panBy } = discMap(300);

    reveal(map, { lat: 2, lng: 0 });

    expect(panBy).toHaveBeenCalledWith(0, 180);
  });

  it.each([
    ["just clear of the panel", 450, 1],
    ["by the far edge, which nothing covers", 1270, 0],
  ])("answers a pin %s beside a side panel", (_where, x, pans) => {
    const { map, panBy } = discMap(5000);

    createPinReveal()({
      request: 1,
      pin: { lat: 4, lng: (x - 200) / 10 },
      map,
      geometry: {
        layout: "panel",
        viewport: { width: 1280, height: 720 },
        panelEdge: 412,
      },
    });

    expect(panBy).toHaveBeenCalledTimes(pans);
  });

  it("leaves a world too small to reach the free part where it is", () => {
    const { map, panBy } = discMap(150);

    reveal(map);

    expect(panBy).not.toHaveBeenCalled();
  });
});
