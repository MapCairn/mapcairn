// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  computeDetentHeights,
  FakeMapAdapter,
  type LatLng,
} from "@mapcairn/core";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ChromeLayoutProvider } from "../chrome/layoutContext";
import { ChromeSurfaceContext } from "../chrome/MapChrome/chromeSurface";
import {
  renderChrome,
  testChromeLayout,
  testMapContext,
} from "../chrome/MapChrome/chromeTestHarness";
import { FIT_MAX_ZOOM } from "../layers/reveal";
import { privateElements } from "../lit/privateElements";
import { useMessages, usePreferences } from "../services";
import type { RouteOutcome } from "../tools";
import { useDirections } from "../tools/sessionHooksHarness";
import { useAnnounce } from "../ui";
import {
  ChromeMapDirections,
  ChromeSheet,
  ChromeToolOverlays,
  useChromeDirectionsPart,
} from "./ChromeParts";

beforeAll(async () => {
  await privateElements.define();
});

afterEach(() => {
  document.documentElement.removeAttribute("dir");
});

/** The chrome as a right-to-left page has it with a side panel open. */
const PANEL = testChromeLayout({
  layout: "panel",
  viewport: { width: 800, height: 600 },
  panelEdge: 300,
});

describe("ChromeSheet", () => {
  function Sheet() {
    return (
      <ChromeSheet
        messages={useMessages()}
        announce={useAnnounce()}
        reducedMotion={usePreferences().reducedMotion}
        id="sheet"
        open
        title="Map options"
        onClose={() => {}}
        detent="half"
        onDetentChange={() => {}}
      />
    );
  }
  const sheet = () => <Sheet />;
  const surface = () => ({
    publishSheetDetent: vi.fn(),
    publishPanelEdge: vi.fn(),
    endStackMaxHeight: null,
    tourHidden: false,
  });

  it("feeds the sheet layout, the chrome's height and where to publish its top and detent", () => {
    const publishSheetTop = vi.fn();
    const published = surface();
    renderChrome(
      <ChromeSurfaceContext.Provider value={published}>
        {sheet()}
      </ChromeSurfaceContext.Provider>,
      {
        map: null,
        layout: testChromeLayout({
          viewport: { width: 390, height: 800 },
          publishSheetTop,
        }),
      },
    );

    const { half } = computeDetentHeights({
      viewportHeight: 800,
      insetBottom: 0,
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(publishSheetTop).toHaveBeenLastCalledWith(800 - half);
    expect(published.publishSheetDetent).toHaveBeenLastCalledWith("half");
  });

  it("feeds the panel layout and where to publish the panel's edge", () => {
    const published = surface();
    renderChrome(
      <ChromeSurfaceContext.Provider value={published}>
        {sheet()}
      </ChromeSurfaceContext.Provider>,
      { map: null, layout: PANEL },
    );

    expect(screen.getByRole("complementary")).toBeInTheDocument();
    expect(published.publishPanelEdge).toHaveBeenLastCalledWith(
      expect.any(Number),
    );
    expect(published.publishPanelEdge).not.toHaveBeenLastCalledWith(null);
  });
});

describe("ChromeToolOverlays", () => {
  it("puts the directions crosshair in the middle of what the chrome leaves free", () => {
    render(
      <ChromeLayoutProvider value={PANEL}>
        <ChromeToolOverlays
          direction="rtl"
          highlights={null}
          map={testMapContext()}
          selected={null}
          drawn={null}
          accuracy={null}
          measure={null}
          directions={{ stops: [], showCrosshair: true }}
          pin={null}
        />
      </ChromeLayoutProvider>,
    );

    const lines = screen
      .getByTestId("directions-crosshair")
      .querySelectorAll("line");
    expect(Number(lines[1]?.getAttribute("x1"))).toBe(250);
  });
});

describe("useChromeDirectionsPart", () => {
  it("lets 'at the map centre' mean the middle of what the chrome leaves free", () => {
    const adapter = new FakeMapAdapter();
    let centre: () => LatLng | null = () => null;
    function Probe() {
      const directions = useDirections("metric");
      centre = useChromeDirectionsPart(
        { directions, pin: null },
        testMapContext({ adapter }),
      ).centre;
      return null;
    }

    renderChrome(<Probe />, {
      layout: testChromeLayout({
        layout: "panel",
        viewport: { width: 1280, height: 720 },
        panelEdge: 412,
      }),
    });

    expect(centre()).toEqual(adapter.unproject({ x: 846, y: 360 }));
  });

  it("puts that middle on the other side of a right-to-left page", () => {
    document.documentElement.dir = "rtl";
    const adapter = new FakeMapAdapter();
    let centre: () => LatLng | null = () => null;
    function Probe() {
      const directions = useDirections("metric");
      centre = useChromeDirectionsPart(
        { directions, pin: null },
        testMapContext({ adapter }),
      ).centre;
      return null;
    }

    renderChrome(<Probe />, {
      layout: testChromeLayout({
        layout: "panel",
        viewport: { width: 1280, height: 720 },
        panelEdge: 412,
      }),
    });

    expect(centre()).toEqual(adapter.unproject({ x: 434, y: 360 }));
  });
});

describe("ChromeMapDirections", () => {
  const ROUTE: RouteOutcome = {
    kind: "route",
    mode: "drive",
    stops: [
      { id: "a", position: { lat: 48.8566, lng: 2.3522 } },
      { id: "b", position: { lat: 48.9, lng: 2.4 } },
    ],
    legs: [
      {
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: [
            [2.3522, 48.8566],
            [2.4, 48.9],
          ],
        },
        properties: { distance: 6000, duration: 600 },
      },
    ],
    distance: 6000,
    duration: 600,
  };

  it("fits the route clear of what the chrome covers", () => {
    const adapter = new FakeMapAdapter();
    const fit = vi.spyOn(adapter, "fitBounds");

    render(
      <ChromeLayoutProvider value={PANEL}>
        <ChromeMapDirections adapter={adapter} result={ROUTE} direction="rtl" />
      </ChromeLayoutProvider>,
    );

    expect(fit).toHaveBeenCalledWith(expect.anything(), {
      maxZoom: FIT_MAX_ZOOM,
      padding: { top: 88, right: 332, bottom: 32, left: 80 },
    });
  });
});
