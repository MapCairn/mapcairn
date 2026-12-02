// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMapAdapter, type RouteLeg } from "@mapcairn/core";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChromeLayoutProvider } from "../../chrome/layoutContext";
import {
  testChromeLayout,
  testMapContext,
} from "../../chrome/MapChrome/chromeTestHarness";
import { MapContext } from "../../host";
import { FIT_MAX_ZOOM } from "../../layers/reveal";
import {
  AREA_LAYER_ID,
  MapDirections,
  ROUTE_CASING_LAYER_ID,
  ROUTE_LAYER_ID,
} from "./MapDirections";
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

function renderIn(ui: React.ReactNode, adapter = new FakeMapAdapter()) {
  const view = render(
    <ChromeLayoutProvider
      value={testChromeLayout({ viewport: { width: 390, height: 800 } })}
    >
      <MapContext.Provider value={testMapContext({ adapter })}>
        {ui}
      </MapContext.Provider>
    </ChromeLayoutProvider>,
  );
  return { ...view, adapter };
}

describe("MapDirections", () => {
  it("draws a route as a casing under the line, and nothing else", () => {
    const { adapter } = renderIn(<MapDirections result={ROUTE} />);
    expect(adapter.drawnLayers().map((layer) => layer.id)).toEqual([
      ROUTE_CASING_LAYER_ID,
      ROUTE_LAYER_ID,
    ]);
  });

  it("draws an area as one shape layer", () => {
    const { adapter } = renderIn(<MapDirections result={AREA} />);
    expect(adapter.drawnLayers()).toEqual([
      { id: AREA_LAYER_ID, kind: "shapes", count: 1 },
    ]);
  });

  it("draws nothing for no result, and removes what it drew when the result goes", () => {
    const adapter = new FakeMapAdapter();
    const view = renderIn(<MapDirections result={ROUTE} />, adapter);
    expect(adapter.drawnLayers()).toHaveLength(2);
    view.rerender(
      <ChromeLayoutProvider value={testChromeLayout()}>
        <MapContext.Provider value={testMapContext({ adapter })}>
          <MapDirections result={null} />
        </MapContext.Provider>
      </ChromeLayoutProvider>,
    );
    expect(adapter.drawnLayers()).toEqual([]);
  });

  it("swaps a route for an area without leaving the route behind", () => {
    const adapter = new FakeMapAdapter();
    const view = renderIn(<MapDirections result={ROUTE} />, adapter);
    view.rerender(
      <ChromeLayoutProvider value={testChromeLayout()}>
        <MapContext.Provider value={testMapContext({ adapter })}>
          <MapDirections result={AREA} />
        </MapContext.Provider>
      </ChromeLayoutProvider>,
    );
    expect(adapter.drawnLayers().map((layer) => layer.id)).toEqual([
      AREA_LAYER_ID,
    ]);
  });

  it("fits the map to the result, no closer than the route fit limit", () => {
    const { adapter } = renderIn(<MapDirections result={ROUTE} />);
    const view = adapter.getView();
    expect(view.zoom).toBeLessThanOrEqual(FIT_MAX_ZOOM);
    expect(view.center.lat).toBeCloseTo((48.8566 + 48.9) / 2, 3);
    expect(view.center.lng).toBeCloseTo((2.3522 + 2.4) / 2, 3);
  });

  it("fits a route clear of the right-hand panel and left-hand controls", () => {
    document.documentElement.dir = "rtl";
    const adapter = new FakeMapAdapter();
    const fit = vi.spyOn(adapter, "fitBounds");
    render(
      <ChromeLayoutProvider
        value={testChromeLayout({
          layout: "panel",
          viewport: { width: 800, height: 600 },
          panelEdge: 300,
        })}
      >
        <MapContext.Provider value={testMapContext({ adapter })}>
          <MapDirections result={ROUTE} />
        </MapContext.Provider>
      </ChromeLayoutProvider>,
    );
    expect(fit).toHaveBeenCalledWith(expect.anything(), {
      maxZoom: FIT_MAX_ZOOM,
      padding: { top: 88, right: 332, bottom: 32, left: 80 },
    });
  });

  it("does nothing before the map has mounted", () => {
    render(
      <ChromeLayoutProvider value={testChromeLayout()}>
        <MapContext.Provider value={testMapContext({ adapter: null })}>
          <MapDirections result={ROUTE} />
        </MapContext.Provider>
      </ChromeLayoutProvider>,
    );
    expect(screen.queryByTestId("anything")).toBeNull();
  });
});
