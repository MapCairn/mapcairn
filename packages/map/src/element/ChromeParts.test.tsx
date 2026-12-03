// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createMessageCatalogue,
  DEFAULT_FAKE_VIEW,
  EN_GB_CATALOGUE,
  FakeLayerCatalogue,
  formatLatLng,
  SAMPLE_FEED_LAYER,
  type TourStep,
} from "@mapcairn/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode, useMemo } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { endStackContent } from "../chrome/EndStack/endStackContent";
import { endStackMinHeightForZoom } from "../chrome/EndStack/endStackHeight";
import { createFocusTargets } from "../chrome/focusTargets";
import { ChromeLayoutProvider } from "../chrome/layoutContext";
import {
  ChromeSurfaceContext,
  type ChromeSurfaceValue,
} from "../chrome/MapChrome/chromeSurface";
import {
  renderChrome,
  testChromeLayout,
  testMapContext,
} from "../chrome/MapChrome/chromeTestHarness";
import { MapContext, useMap } from "../host";
import { useDataLayers } from "../layers/dataLayersHarness";
import { mapKeyContent } from "../layers/mapKeyContent";
import { privateElements } from "../lit/privateElements";
import { ServicesProvider, useMessages, usePreferences } from "../services";
import { useControlledTour } from "../tools/Tour/tourControllerHarness";
import { LiveRegionProvider, useAnnounce } from "../ui/LiveRegion";
import {
  ChromeEndStack,
  ChromeMapKey,
  ChromeReadout,
  ChromeTourCard,
} from "./ChromeParts";

beforeAll(async () => {
  await privateElements.define();
});

const LATLNG = { lat: -26.2041, lng: 28.0473 };

function surface(
  overrides: Partial<ChromeSurfaceValue> = {},
): ChromeSurfaceValue {
  return {
    publishSheetDetent: () => {},
    publishPanelEdge: () => {},
    endStackMaxHeight: null,
    tourHidden: false,
    ...overrides,
  };
}

function withSurface(value: ChromeSurfaceValue, ui: ReactNode) {
  return (
    <ChromeSurfaceContext.Provider value={value}>
      {ui}
    </ChromeSurfaceContext.Provider>
  );
}

describe("ChromeReadout", () => {
  /** Reads what the mount reads and hands the readout its words and its map. */
  function Readout() {
    const messages = useMessages();
    const { adapter, view, hostElement } = useMap();
    return (
      <ChromeReadout
        messages={messages}
        landmarkName="Map scale"
        adapter={adapter}
        view={view}
        hostElement={hostElement}
        reducedMotion={usePreferences().reducedMotion}
        units="metric"
        cursor={LATLNG}
        onCursorLeave={() => {}}
      />
    );
  }
  const readout = () => <Readout />;
  const map = testMapContext({
    view: { ...DEFAULT_FAKE_VIEW, zoom: 12.4 },
  });

  it("shows the zoom only for a fine pointer in the panel layout", () => {
    renderChrome(readout(), {
      map,
      layout: testChromeLayout({ finePointer: true, layout: "panel" }),
    });

    expect(screen.getByText("z 12.4")).toBeInTheDocument();
    expect(screen.getByText(formatLatLng(LATLNG))).toBeInTheDocument();
  });

  it("keeps the coordinates but not the zoom in the sheet layout", () => {
    renderChrome(readout(), {
      map,
      layout: testChromeLayout({ finePointer: true, layout: "sheet" }),
    });

    expect(screen.queryByText("z 12.4")).toBeNull();
    expect(screen.getByText(formatLatLng(LATLNG))).toBeInTheDocument();
  });

  it("shows neither without a fine pointer", () => {
    renderChrome(readout(), {
      map,
      layout: testChromeLayout({ finePointer: false, layout: "panel" }),
    });

    expect(screen.queryByText("z 12.4")).toBeNull();
    expect(screen.queryByText(formatLatLng(LATLNG))).toBeNull();
  });
});

describe("ChromeEndStack", () => {
  const words = endStackContent(
    createMessageCatalogue("en-GB", EN_GB_CATALOGUE, EN_GB_CATALOGUE),
    "Map tools",
  );
  const focus = createFocusTargets(vi.fn());
  const stack = () => (
    <ChromeEndStack
      focus={focus}
      content={words}
      zoomButtons={null}
      finePointer
      bearing={0}
      onResetBearing={() => {}}
      canZoomIn
      canZoomOut
      onZoomIn={() => {}}
      onZoomOut={() => {}}
    />
  );
  const zoomGroup = () =>
    screen.queryByRole("group", { name: "Zoom controls" });
  const needed = endStackMinHeightForZoom(false, false, false, 0);

  it("judges the zoom group by the height without status messages first", () => {
    renderChrome(
      withSurface(
        surface({
          endStackMaxHeight: needed - 100,
          endStackZoomHeight: needed,
        }),
        stack(),
      ),
    );

    expect(zoomGroup()).toBeInTheDocument();
  });

  it("falls back to the stack's own height, and yields when it is short", () => {
    renderChrome(
      withSurface(
        surface({ endStackMaxHeight: needed - 1, endStackZoomHeight: null }),
        stack(),
      ),
    );

    expect(zoomGroup()).toBeNull();
  });

  it("has all the room it needs before the first measurement", () => {
    renderChrome(withSurface(surface(), stack()));

    expect(zoomGroup()).toBeInTheDocument();
  });

  it("keeps the same Zoom in button, and its focus, while a status message changes the stack's own height", () => {
    const tall = needed + 150;
    const { rerenderChrome } = renderChrome(
      withSurface(
        surface({ endStackMaxHeight: tall, endStackZoomHeight: needed }),
        stack(),
      ),
    );
    const zoomIn = screen.getByRole("button", { name: "Zoom in" });
    zoomIn.focus();

    rerenderChrome(
      withSurface(
        surface({
          endStackMaxHeight: needed - 100,
          endStackZoomHeight: needed,
        }),
        stack(),
      ),
    );

    expect(screen.getByRole("button", { name: "Zoom in" })).toBe(zoomIn);
    expect(zoomIn).toHaveFocus();
  });
});

describe("ChromeMapKey", () => {
  const MESSAGES = createMessageCatalogue(
    "en-GB",
    EN_GB_CATALOGUE,
    EN_GB_CATALOGUE,
  );

  function Key() {
    const layers = useDataLayers({ now: () => Date.UTC(2026, 10, 9, 12) });
    return (
      <>
        <button
          type="button"
          onClick={() => layers.setEnabled(SAMPLE_FEED_LAYER.id, true)}
        >
          Turn on
        </button>
        <ChromeMapKey
          content={useMemo(
            () => mapKeyContent(layers.layers, MESSAGES),
            [layers.layers],
          )}
          idPrefix="key"
        />
      </>
    );
  }

  function expandedAt(width: number, height: number): string | null {
    const services = createFakeServices({
      layers: new FakeLayerCatalogue([SAMPLE_FEED_LAYER]),
    });
    const view = render(
      <ServicesProvider services={services}>
        <LiveRegionProvider>
          <MapContext.Provider value={testMapContext()}>
            <ChromeLayoutProvider
              value={testChromeLayout({ viewport: { width, height } })}
            >
              <Key />
            </ChromeLayoutProvider>
          </MapContext.Provider>
        </LiveRegionProvider>
      </ServicesProvider>,
    );
    act(() => screen.getByRole("button", { name: "Turn on" }).click());
    const expanded = screen
      .getByRole("button", { name: /^Key, \d+ layers?$/ })
      .getAttribute("aria-expanded");
    view.unmount();
    return expanded;
  }

  it("starts open at the chrome's desktop size, minimised at its phone size", () => {
    expect(expandedAt(1280, 720)).toBe("true");
    expect(expandedAt(390, 844)).toBe("false");
  });
});

describe("ChromeTourCard", () => {
  const STEPS: readonly TourStep[] = [
    {
      id: "search",
      heading: "Find a place",
      text: "Type a place in Search.",
      advance: { kind: "surface", surface: "search" },
    },
  ];
  const WELCOME = {
    heading: "New here?",
    text: "A short tour shows how.",
    announcement: "A short tour is available.",
  };
  const ENDING = { heading: "Tour finished", text: "Help can start it again." };

  const focus = createFocusTargets(vi.fn());

  function Card() {
    const { tour } = useControlledTour({ steps: STEPS, version: 2 });
    const messages = useMessages();
    const announce = useAnnounce();
    const { reducedMotion } = usePreferences();
    return (
      <ChromeTourCard
        messages={messages}
        announce={announce}
        reducedMotion={reducedMotion}
        focus={focus}
        tour={tour}
        welcome={WELCOME}
        ending={ENDING}
      />
    );
  }

  let services = createFakeServices();
  beforeEach(() => {
    // Taking the tour stores that it was seen, so each test starts a new visit.
    services = createFakeServices();
  });
  const tree = (tourHidden: boolean) => (
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        {withSurface(surface({ tourHidden }), <Card />)}
      </LiveRegionProvider>
    </ServicesProvider>
  );
  const heading = () => screen.getByRole("heading", { name: "Find a place" });

  function takeTour(tourHidden: boolean) {
    const view = render(tree(tourHidden));
    fireEvent.click(screen.getByRole("button", { name: "Take the tour" }));
    return view;
  }

  it("takes focus for a step heading while its slot shows", () => {
    takeTour(false);

    expect(document.activeElement).toBe(heading());
  });

  it("takes no focus while its slot is hidden, and takes it once the slot shows", () => {
    const view = takeTour(true);
    expect(document.activeElement).not.toBe(heading());

    view.rerender(tree(false));

    expect(document.activeElement).toBe(heading());
  });
});
