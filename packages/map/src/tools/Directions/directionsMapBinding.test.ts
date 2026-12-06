// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeMapAdapter, type RouteLeg } from "@mapcairn/core";
import { tokenValues } from "@mapcairn/theme";
import { describe, expect, it, vi } from "vitest";
import { FIT_MAX_ZOOM } from "../../layers/reveal";
import {
  AREA_LAYER_ID,
  createDirectionsBinding,
  ROUTE_CASING_LAYER_ID,
  ROUTE_LAYER_ID,
  STOP_DISC_RADIUS_PX,
} from "./directionsMapBinding";
import type { AreaOutcome, RouteOutcome } from "./directionsView";

const LEG: RouteLeg = {
  type: "Feature",
  geometry: {
    type: "LineString",
    coordinates: [
      [2.3522, 48.8566],
      [2.4, 48.9],
    ],
  },
  properties: { distance: 6000, duration: 600 },
};

const ROUTE: RouteOutcome = {
  kind: "route",
  mode: "drive",
  stops: [
    { id: "a", position: { lat: 48.8566, lng: 2.3522 } },
    { id: "b", position: { lat: 48.9, lng: 2.4 } },
  ],
  legs: [LEG],
  distance: 6000,
  duration: 600,
};

const AREA: AreaOutcome = {
  kind: "area",
  mode: "walk",
  minutes: 10,
  origin: { lat: 48.8566, lng: 2.3522 },
  features: [
    {
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [2.3, 48.8],
            [2.4, 48.8],
            [2.4, 48.9],
            [2.3, 48.8],
          ],
        ],
      },
      properties: { minutes: 10 },
    },
  ],
  size: 1,
};

const PADDING = { top: 88, right: 332, bottom: 32, left: 80 };

function bound() {
  const adapter = new FakeMapAdapter();
  const padding = vi.fn(() => PADDING);
  return {
    adapter,
    padding,
    binding: createDirectionsBinding(adapter, padding),
  };
}

const ids = (adapter: FakeMapAdapter) =>
  adapter.drawnLayers().map((layer) => layer.id);

describe("createDirectionsBinding", () => {
  it("draws a route as a casing under the line, and nothing else", () => {
    const { adapter, binding } = bound();
    binding.show(ROUTE);
    expect(ids(adapter)).toEqual([ROUTE_CASING_LAYER_ID, ROUTE_LAYER_ID]);
  });

  it("draws the route in the palette's blue over a halo-coloured casing, the casing wider", () => {
    const { adapter, binding } = bound();
    const set = vi.spyOn(adapter, "setShapeLayer");
    binding.show(ROUTE);
    const [casing, line] = set.mock.calls.map(([, layer]) => layer);
    expect(casing?.colour).toBe(tokenValues.dataMarker.halo);
    expect(line?.colour).toBe(tokenValues.dataPalette.blue);
    expect(casing?.lineWidth).toBeGreaterThan(line?.lineWidth ?? 0);
    expect(line?.geometries).toEqual([LEG.geometry]);
  });

  it("draws an area as one shape layer", () => {
    const { adapter, binding } = bound();
    binding.show(AREA);
    expect(adapter.drawnLayers()).toEqual([
      { id: AREA_LAYER_ID, kind: "shapes", count: 1 },
    ]);
  });

  it("draws nothing for no result, and removes what it drew when the result goes", () => {
    const { adapter, binding } = bound();
    binding.show(ROUTE);
    expect(adapter.drawnLayers()).toHaveLength(2);
    binding.show(null);
    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("swaps a route for an area without leaving the route behind", () => {
    const { adapter, binding } = bound();
    binding.show(ROUTE);
    binding.show(AREA);
    expect(ids(adapter)).toEqual([AREA_LAYER_ID]);
  });

  it("fits the map to the result, no closer than the route fit limit", () => {
    const { adapter, binding } = bound();
    binding.show(ROUTE);
    const view = adapter.getView();
    expect(view.zoom).toBeLessThanOrEqual(FIT_MAX_ZOOM);
    expect(view.center.lat).toBeCloseTo((48.8566 + 48.9) / 2, 3);
    expect(view.center.lng).toBeCloseTo((2.3522 + 2.4) / 2, 3);
  });

  it("fits with the padding it is given when the result comes, and reads it then", () => {
    const { adapter, binding, padding } = bound();
    const fit = vi.spyOn(adapter, "fitBounds");
    expect(padding).not.toHaveBeenCalled();
    binding.show(ROUTE);
    expect(fit).toHaveBeenCalledWith(expect.anything(), {
      maxZoom: FIT_MAX_ZOOM,
      padding: expect.anything(),
    });
    expect(padding).toHaveBeenCalledTimes(1);
  });

  it("keeps a stop's whole disc inside the room it is given, on every side", () => {
    const { adapter, binding } = bound();
    const fit = vi.spyOn(adapter, "fitBounds");
    binding.show(ROUTE);
    const room = STOP_DISC_RADIUS_PX * 2;
    expect(fit.mock.calls[0]?.[1]?.padding).toEqual({
      top: PADDING.top + room,
      right: PADDING.right + room,
      bottom: PADDING.bottom + room,
      left: PADDING.left + room,
    });
  });

  it("neither draws nor fits again for the result it already shows", () => {
    const { adapter, binding } = bound();
    binding.show(ROUTE);
    const set = vi.spyOn(adapter, "setShapeLayer");
    const fit = vi.spyOn(adapter, "fitBounds");
    binding.show(ROUTE);
    expect(set).not.toHaveBeenCalled();
    expect(fit).not.toHaveBeenCalled();
  });

  it("draws and fits again for a new result object, even one equal to the last", () => {
    const { adapter, binding } = bound();
    binding.show(ROUTE);
    const set = vi.spyOn(adapter, "setShapeLayer");
    const fit = vi.spyOn(adapter, "fitBounds");
    binding.show({ ...ROUTE });
    expect(set).toHaveBeenCalledTimes(2);
    expect(fit).toHaveBeenCalledTimes(1);
  });

  it("does not fit a result that has no places to fit to", () => {
    const { adapter, binding } = bound();
    const fit = vi.spyOn(adapter, "fitBounds");
    binding.show({ ...AREA, features: [] });
    expect(fit).not.toHaveBeenCalled();
  });

  it("takes everything off the map when it stops, and draws nothing after", () => {
    const { adapter, binding } = bound();
    binding.show(ROUTE);
    binding.stop();
    expect(adapter.drawnLayers()).toEqual([]);
    binding.show(AREA);
    expect(adapter.drawnLayers()).toEqual([]);
    expect(() => binding.stop()).not.toThrow();
  });
});
