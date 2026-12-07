// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  boundsAroundPoint,
  computeDetentHeights,
  FakeMapAdapter,
  sampleArea,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import {
  coveredPadding,
  FIT_MAX_ZOOM,
  fitClearOfChrome,
  fitPadding,
  freeCentre,
  REVEAL_CLEARANCE,
  REVEAL_DETENT,
  type RevealGeometry,
  revealOffset,
  revealPoint,
  SHOW_ON_MAP_MIN_ZOOM,
  scrollToTop,
  showFeatureOnMap,
  type TapState,
  tappedCard,
} from "./reveal";

const PHONE: RevealGeometry = {
  layout: "sheet",
  viewport: { width: 390, height: 844 },
  panelEdge: null,
};
const DESKTOP: RevealGeometry = {
  layout: "panel",
  viewport: { width: 1280, height: 720 },
  panelEdge: 412,
};

describe("FIT_MAX_ZOOM", () => {
  it("keeps a fitted result at street level or wider", () => {
    expect(FIT_MAX_ZOOM).toBe(16);
  });
});

describe("fitPadding", () => {
  it("mirrors the panel and end-stack clearance in right-to-left layouts", () => {
    expect(fitPadding({ ...DESKTOP, direction: "rtl" })).toEqual({
      top: 88,
      right: 444,
      bottom: 32,
      left: 80,
    });
    expect(fitPadding({ ...PHONE, direction: "rtl" })).toEqual({
      top: 88,
      right: 32,
      bottom: 454,
      left: 80,
    });
  });

  it("keeps room for the search pill and the end stack beyond what the panel covers", () => {
    expect(
      fitPadding({
        layout: "panel",
        viewport: { width: 1280, height: 800 },
        panelEdge: 372,
      }),
    ).toEqual({ top: 88, right: 80, bottom: 32, left: 404 });
  });

  it("keeps clear of the Draw toolbar where it floats over the map", () => {
    // The toolbar's top is 640 of 720, so 80 px of the map is under it.
    expect(fitPadding({ ...DESKTOP, toolbarTop: 640 })).toEqual({
      top: 88,
      right: 80,
      bottom: 112,
      left: 444,
    });
  });

  it("keeps clear of whichever of the sheet and the toolbar covers more", () => {
    // The toolbar rides above the sheet, 40 px over it: the sheet's 422 plus
    // the toolbar's height is what is covered.
    expect(fitPadding({ ...PHONE, toolbarTop: 844 - 422 - 40 })).toEqual({
      top: 88,
      right: 80,
      bottom: 494,
      left: 32,
    });
    expect(fitPadding({ ...PHONE, toolbarTop: 800 })).toEqual({
      top: 88,
      right: 80,
      bottom: 454,
      left: 32,
    });
  });

  it("ignores a toolbar that is not there", () => {
    const none = { top: 88, right: 80, bottom: 32, left: 444 };
    expect(fitPadding({ ...DESKTOP, toolbarTop: null })).toEqual(none);
    expect(fitPadding({ ...DESKTOP, toolbarTop: 720 })).toEqual(none);
  });

  it("keeps clear of the bar under the search pill where no panel is open, at 1440x900", () => {
    // The pill ends at 60 and the bar at 198: the shape's top-left corner must not run under it.
    const padding = fitPadding({
      layout: "panel",
      viewport: { width: 1440, height: 900 },
      panelEdge: null,
      topStartBottom: 198,
      endStackEdge: 60,
    });
    expect(padding).toEqual({ top: 214, right: 80, bottom: 32, left: 32 });
  });

  it("keeps the fixed room where the measured edges are nearer, and grows with larger text", () => {
    const base = { ...PHONE, topStartBottom: 60, endStackEdge: 60 };
    expect(fitPadding(base)).toEqual(fitPadding(PHONE));
    // Larger text makes the pill and the stack bigger.
    expect(
      fitPadding({ ...base, topStartBottom: 120, endStackEdge: 140 }),
    ).toEqual({ top: 136, right: 156, bottom: 454, left: 32 });
    expect(
      fitPadding({
        ...base,
        topStartBottom: 120,
        endStackEdge: 140,
        direction: "rtl",
      }),
    ).toEqual({ top: 136, right: 32, bottom: 454, left: 156 });
  });

  it("gives up the measured room axis by axis, as far as the map needs, and no further than the fixed room", () => {
    // Desktop at 200% text: the bar reaches down to 434, and the toolbar up to 466.
    const crowded: RevealGeometry = {
      layout: "panel",
      viewport: { width: 1440, height: 900 },
      panelEdge: null,
      toolbarTop: 466,
      topStartBottom: 434,
      endStackEdge: 100,
    };
    // The toolbar keeps its 466; the bar's side gives up room to leave 128 px
    // of the map (900 - 466 - 128), which is less than the bar's 450. The end
    // stack's side is measured and the width is not short, so it is kept.
    expect(fitPadding(crowded)).toEqual({
      top: 306,
      right: 116,
      bottom: 466,
      left: 32,
    });
  });

  it("shrinks only the axis that is short, here the width beside a wide end stack", () => {
    const narrow: RevealGeometry = {
      layout: "panel",
      viewport: { width: 320, height: 900 },
      panelEdge: null,
      topStartBottom: 120,
      endStackEdge: 200,
    };
    // Vertically 900 - 136 - 32 is plenty, so the measured top stands; the
    // width keeps 128 px: 320 - 32 - 128 is what the end stack side may take.
    expect(fitPadding(narrow)).toEqual({
      top: 136,
      right: 160,
      bottom: 32,
      left: 32,
    });
    expect(fitPadding({ ...narrow, direction: "rtl" })).toEqual({
      top: 136,
      right: 32,
      bottom: 32,
      left: 160,
    });
  });

  it("keeps the room alone while the map has no size", () => {
    expect(
      fitPadding({
        layout: "sheet",
        viewport: { width: 0, height: 0 },
        panelEdge: null,
      }),
    ).toEqual({ top: 88, right: 80, bottom: 32, left: 32 });
  });
});

describe("fitClearOfChrome", () => {
  const BOX = { south: 1, west: 2, north: 3, east: 4 };

  it.each([
    ["the side panel", DESKTOP, { top: 88, right: 80, bottom: 32, left: 444 }],
    ["the bottom sheet", PHONE, { top: 88, right: 80, bottom: 454, left: 32 }],
  ])(
    "fits a box clear of %s and no closer than street level",
    (_name, geometry, padding) => {
      const fitBounds = vi.fn();

      fitClearOfChrome({ fitBounds }, BOX, geometry);

      expect(fitBounds).toHaveBeenCalledTimes(1);
      expect(fitBounds).toHaveBeenCalledWith(BOX, { maxZoom: 16, padding });
    },
  );
});

describe("coveredPadding", () => {
  it("puts the right-to-left side panel on the right", () => {
    expect(coveredPadding({ ...DESKTOP, direction: "rtl" })).toEqual({
      top: 0,
      right: 412,
      bottom: 0,
      left: 0,
    });
  });

  it("keeps clear of the bottom sheet at the detent a reveal raises it to", () => {
    const heights = computeDetentHeights({
      viewportHeight: 844,
      insetBottom: 0,
    });
    expect(coveredPadding(PHONE)).toEqual({
      top: 0,
      right: 0,
      bottom: heights[REVEAL_DETENT],
      left: 0,
    });
  });

  it("keeps clear of the side panel's right edge", () => {
    expect(coveredPadding(DESKTOP)).toEqual({
      top: 0,
      right: 0,
      bottom: 0,
      left: 412,
    });
  });

  it("treats a side panel whose edge is not known yet as covering nothing", () => {
    expect(coveredPadding({ ...DESKTOP, panelEdge: null })?.left).toBe(0);
  });

  it("has no padding before the map has a size, or when the cover fills it", () => {
    expect(
      coveredPadding({ ...PHONE, viewport: { width: 0, height: 0 } }),
    ).toBeNull();
    expect(coveredPadding({ ...DESKTOP, panelEdge: 1280 })).toBeNull();
  });
});

describe("freeCentre", () => {
  it("centres in the free area to the left of a right-to-left panel", () => {
    expect(freeCentre({ ...DESKTOP, direction: "rtl" })).toEqual({
      x: (1280 - 412) / 2,
      y: 360,
    });
  });

  it("is the middle of the map above the bottom sheet", () => {
    const heights = computeDetentHeights({
      viewportHeight: 844,
      insetBottom: 0,
    });
    expect(freeCentre(PHONE)).toEqual({
      x: 195,
      y: (844 - heights[REVEAL_DETENT]) / 2,
    });
  });

  it("is the middle of the map beside the side panel", () => {
    expect(freeCentre(DESKTOP)).toEqual({ x: (412 + 1280) / 2, y: 360 });
  });

  it("is null before the map has a size", () => {
    expect(
      freeCentre({ ...PHONE, viewport: { width: 0, height: 0 } }),
    ).toBeNull();
  });
});

describe("revealOffset", () => {
  it("moves a point behind a right-to-left panel into the free area", () => {
    expect(
      revealOffset({ x: 1200, y: 360 }, { ...DESKTOP, direction: "rtl" }),
    ).toEqual({ dx: 1200 - (1280 - 412) / 2, dy: 0 });
  });

  it("leaves a point alone when it is clear of the sheet and the edges", () => {
    expect(revealOffset({ x: 195, y: 200 }, PHONE)).toBeNull();
  });

  it("moves a point behind the half sheet to the middle of what shows above it", () => {
    const offset = revealOffset({ x: 195, y: 700 }, PHONE);
    // The sheet covers 422px, so the free part is 0..422 and its middle is 211.
    expect(offset).toEqual({ dx: 0, dy: 700 - 211 });
  });

  it("moves a point close to the sheet's edge, inside the clearance", () => {
    const edge = 844 - 422 - (REVEAL_CLEARANCE - 1);
    expect(revealOffset({ x: 195, y: edge }, PHONE)).not.toBeNull();
  });

  it("moves a point behind the side panel", () => {
    const offset = revealOffset({ x: 100, y: 360 }, DESKTOP);
    expect(offset).toEqual({ dx: 100 - (412 + 1280) / 2, dy: 0 });
  });

  it("moves a point past the right or top edge back in", () => {
    expect(revealOffset({ x: 388, y: 200 }, PHONE)?.dx).toBeGreaterThan(0);
    expect(revealOffset({ x: 195, y: 4 }, PHONE)?.dy).toBeLessThan(0);
  });

  it("never asks for a move without a free region", () => {
    expect(
      revealOffset(
        { x: 0, y: 0 },
        { ...PHONE, viewport: { width: 0, height: 0 } },
      ),
    ).toBeNull();
  });

  it("uses the whole free region when it is too small for the clearance", () => {
    const small: RevealGeometry = {
      layout: "sheet",
      viewport: { width: 100, height: 100 },
      panelEdge: null,
    };
    // Half of 100 is 50px of map above the sheet; 64px clearance cannot fit.
    expect(revealOffset({ x: 50, y: 25 }, small)).toBeNull();
    expect(revealOffset({ x: 50, y: 80 }, small)).not.toBeNull();
  });
});

describe("tappedCard", () => {
  const selected = {} as NonNullable<TapState["selected"]>;
  const choices = [selected];
  const state: TapState = { focusPending: true, selected, choices: null };

  it("is the card of the selected feature, which wins over the list it was opened from", () => {
    expect(tappedCard(state, PHONE)).toBe("card");
    expect(tappedCard({ ...state, choices }, PHONE)).toBe("card");
  });

  it("is the list when a tap found several features", () => {
    expect(tappedCard({ ...state, selected: null, choices }, PHONE)).toBe(
      "choices",
    );
  });

  it("is nothing when no tap asks, or there is nothing to show", () => {
    expect(tappedCard({ ...state, focusPending: false }, PHONE)).toBeNull();
    expect(tappedCard({ ...state, selected: null }, PHONE)).toBeNull();
  });

  it("waits for the side panel to say where it ends, and no longer", () => {
    expect(tappedCard(state, { ...DESKTOP, panelEdge: null })).toBeNull();
    expect(tappedCard(state, DESKTOP)).toBe("card");
  });
});

describe("scrollToTop", () => {
  it.each([
    [false, "smooth"],
    [true, "auto"],
  ])(
    "brings the element to the top, with reduced motion %s scrolling %s",
    (reducedMotion, behavior) => {
      const scrollIntoView = vi.fn();
      scrollToTop({ scrollIntoView } as unknown as HTMLElement, reducedMotion);
      expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({
        block: "start",
        behavior,
      });
    },
  );

  it("does nothing without an element, or one that cannot scroll", () => {
    expect(() => {
      scrollToTop(null, false);
      scrollToTop({} as HTMLElement, false);
    }).not.toThrow();
  });
});

describe("revealPoint", () => {
  const geometry: RevealGeometry = {
    layout: "sheet",
    viewport: { width: 800, height: 600 },
    panelEdge: null,
  };
  const at = (center: { lat: number; lng: number }) => {
    const map = new FakeMapAdapter();
    map.setView({ center, zoom: 5 });
    return { map, pan: vi.spyOn(map, "panBy") };
  };

  it("pans a point from behind the sheet to the middle of what shows", () => {
    const { map, pan } = at({ lat: 20, lng: 10 });
    revealPoint(map, { lat: 20, lng: 10 }, geometry);
    expect(pan).toHaveBeenCalledExactlyOnceWith(0, 150);
  });

  it("leaves a point that already shows where it is", () => {
    const { map, pan } = at({ lat: 20, lng: 10 });
    revealPoint(map, map.unproject({ x: 400, y: 100 }), geometry);
    expect(pan).not.toHaveBeenCalled();
  });
});

describe("showFeatureOnMap", () => {
  const geometry: RevealGeometry = {
    layout: "sheet",
    viewport: { width: 800, height: 600 },
    panelEdge: null,
  };
  const spies = () => {
    const map = new FakeMapAdapter();
    return {
      map,
      fit: vi.spyOn(map, "fitBounds"),
      set: vi.spyOn(map, "setView"),
    };
  };
  const point = samplePoint("a", {}, [10, 20]);
  const area = sampleArea("zone", {}, [2.35, 48.85], 2);

  it("fits a shape whole, clear of the sheet, the search pill and the end stack", () => {
    const { map, fit } = spies();
    showFeatureOnMap(map, area, geometry);
    expect(fit).toHaveBeenCalledTimes(1);
    expect(fit.mock.calls[0]?.[0]).toEqual({
      west: expect.closeTo(0.35),
      east: expect.closeTo(4.35),
      south: expect.any(Number),
      north: expect.any(Number),
    });
    expect(fit.mock.calls[0]?.[1]).toEqual({ padding: fitPadding(geometry) });
  });

  it("centres a point in what the sheet leaves free, from no closer than the regional zoom", () => {
    const { map, fit } = spies();
    showFeatureOnMap(map, point, geometry);
    expect(fit).toHaveBeenCalledExactlyOnceWith(
      boundsAroundPoint({ lat: 20, lng: 10 }, 50),
      {
        maxZoom: SHOW_ON_MAP_MIN_ZOOM,
        padding: coveredPadding(geometry),
      },
    );
    expect(map.getView().center.lat).toBeCloseTo(20);
  });

  it("keeps a closer zoom", () => {
    const { map, fit } = spies();
    map.setView({ zoom: 9 });
    showFeatureOnMap(map, point, geometry);
    expect(fit.mock.calls[0]?.[1]?.maxZoom).toBe(9);
  });

  it("only centres the point where there is no map size to keep clear of", () => {
    const { map, fit, set } = spies();
    showFeatureOnMap(map, point, {
      ...geometry,
      viewport: { width: 0, height: 0 },
    });
    expect(fit).not.toHaveBeenCalled();
    expect(set).toHaveBeenCalledExactlyOnceWith({
      center: { lat: 20, lng: 10 },
      zoom: SHOW_ON_MAP_MIN_ZOOM,
    });
  });

  it("does nothing for a feature with no coordinates", () => {
    const { map, fit, set } = spies();
    showFeatureOnMap(
      map,
      { ...point, geometry: { type: "LineString", coordinates: [] } },
      geometry,
    );
    expect(fit).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });
});
