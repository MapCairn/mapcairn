// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMapAdapter, type MapAdapter, type RouteLeg } from "@mapcairn/core";
import { render } from "@testing-library/react";
import { cloneElement, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChromeGeometry } from "../../chrome/layoutContext";
import { FIT_MAX_ZOOM } from "../../layers/reveal";
import {
  AREA_LAYER_ID,
  ROUTE_CASING_LAYER_ID,
  ROUTE_LAYER_ID,
} from "./directionsMapBinding";
import { MapDirections, type MapDirectionsProps } from "./MapDirections";
import type { AreaOutcome, RouteOutcome } from "./useDirections";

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

afterEach(() => {
  document.documentElement.removeAttribute("dir");
});

const PHONE: ChromeGeometry = {
  layout: "sheet",
  viewport: { width: 390, height: 800 },
  panelEdge: null,
};

/** The part, on a phone unless it is told where the chrome leaves the map free. */
function Directions(
  props: Omit<MapDirectionsProps, "geometry" | "adapter"> & {
    readonly geometry?: ChromeGeometry;
    readonly adapter?: MapDirectionsProps["adapter"];
  },
) {
  return <MapDirections geometry={PHONE} adapter={null} {...props} />;
}

/** The part, given the map's engine as the mount gives it. */
function inMap(
  ui: ReactElement<{ readonly adapter?: MapAdapter | null }>,
  adapter: FakeMapAdapter | null,
) {
  return cloneElement(ui, { adapter });
}

const ids = (adapter: FakeMapAdapter) =>
  adapter.drawnLayers().map((layer) => layer.id);

describe("MapDirections", () => {
  it("draws the result it is given on the map in context", () => {
    const adapter = new FakeMapAdapter();
    render(inMap(<Directions result={ROUTE} />, adapter));
    expect(ids(adapter)).toEqual([ROUTE_CASING_LAYER_ID, ROUTE_LAYER_ID]);
  });

  it("draws the new result when it changes, and removes it when the result goes", () => {
    const adapter = new FakeMapAdapter();
    const view = render(inMap(<Directions result={ROUTE} />, adapter));
    view.rerender(inMap(<Directions result={AREA} />, adapter));
    expect(ids(adapter)).toEqual([AREA_LAYER_ID]);
    view.rerender(inMap(<Directions result={null} />, adapter));
    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("takes what it drew off the map when it unmounts", () => {
    const adapter = new FakeMapAdapter();
    const view = render(inMap(<Directions result={ROUTE} />, adapter));
    view.unmount();
    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("draws the result again on a new map, and takes it off the old one", () => {
    const first = new FakeMapAdapter();
    const second = new FakeMapAdapter();
    const view = render(inMap(<Directions result={ROUTE} />, first));
    view.rerender(inMap(<Directions result={ROUTE} />, second));
    expect(first.drawnLayers()).toEqual([]);
    expect(ids(second)).toEqual([ROUTE_CASING_LAYER_ID, ROUTE_LAYER_ID]);
  });

  it("fits a route once, clear of the right-hand panel and left-hand controls, and not again when the panel moves", () => {
    document.documentElement.dir = "rtl";
    const adapter = new FakeMapAdapter();
    const fit = vi.spyOn(adapter, "fitBounds");
    const panel = (panelEdge: number) =>
      inMap(
        <Directions
          result={ROUTE}
          geometry={{
            layout: "panel",
            viewport: { width: 800, height: 600 },
            panelEdge,
          }}
        />,
        adapter,
      );
    const view = render(panel(300));
    expect(fit).toHaveBeenCalledWith(expect.anything(), {
      maxZoom: FIT_MAX_ZOOM,
      padding: { top: 88, right: 332, bottom: 32, left: 80 },
    });
    view.rerender(panel(400));
    expect(fit).toHaveBeenCalledTimes(1);
  });

  it("fits a later result with the layout as it is then", () => {
    document.documentElement.dir = "rtl";
    const adapter = new FakeMapAdapter();
    const fit = vi.spyOn(adapter, "fitBounds");
    const panel = (panelEdge: number, result: AreaOutcome | RouteOutcome) =>
      inMap(
        <Directions
          result={result}
          geometry={{
            layout: "panel",
            viewport: { width: 800, height: 600 },
            panelEdge,
          }}
        />,
        adapter,
      );
    const view = render(panel(300, ROUTE));
    view.rerender(panel(400, AREA));
    expect(fit).toHaveBeenLastCalledWith(expect.anything(), {
      maxZoom: FIT_MAX_ZOOM,
      padding: { top: 88, right: 432, bottom: 32, left: 80 },
    });
  });

  it("does nothing before the map has mounted", () => {
    expect(() =>
      render(inMap(<Directions result={ROUTE} />, null)),
    ).not.toThrow();
  });
});
