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
 * A map whose world is a disc round the middle of the phone, as a globe zoomed
 * far out is: a pixel off it answers with the place at its edge.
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
      x: middle.x + lng,
      y: middle.y - lat,
    }),
    unproject: (point: PixelPoint) => {
      const { x, y } = onDisc(point);
      return { lat: middle.y - y, lng: x - middle.x };
    },
    getView: () => ({ center: PIN, zoom: 0, bearing: 0 }),
    panBy,
  } as unknown as RevealMap;
  return { map, panBy };
}

/**
 * A flat map, ten pixels to a degree, centred just west of the antimeridian. As
 * the port's, `project` takes the copy of the world a longitude names and
 * `unproject` answers within [-180, 180).
 */
function antimeridianMap() {
  const centre = 179.9;
  const panBy = vi.fn();
  const map = {
    project: ({ lat, lng }: LatLng) => ({
      x: 200 + (lng - centre) * 10,
      y: 400 - lat * 10,
    }),
    unproject: ({ x, y }: PixelPoint) => {
      const lng = centre + (x - 200) / 10;
      return { lat: (400 - y) / 10, lng: ((lng + 540) % 360) - 180 };
    },
    getView: () => ({ center: { lat: 0, lng: centre }, zoom: 4, bearing: 0 }),
    panBy,
  } as unknown as RevealMap;
  return { map, panBy };
}

describe("placeAt", () => {
  it("is the place under a pixel of the world", () => {
    expect(placeAt(discMap(300).map, { x: 200, y: 200 })).toEqual({
      lat: 200,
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

  it("leaves a world too small to reach the free part where it is", () => {
    const { map, panBy } = discMap(150);

    reveal(map);

    expect(panBy).not.toHaveBeenCalled();
  });
});
