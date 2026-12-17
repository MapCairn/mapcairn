// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import {
  chromeGeometryOf,
  endStackHeightOf,
  readoutFor,
  sheetFeedOf,
} from "./chromeSelectors";
import { createChromeSession } from "./chromeSession";

const LATLNG = { lat: -26.2041, lng: 28.0473 };

/** A state the session has measured, with only what a test names changed. */
function stateWith(changes: Partial<ReturnType<typeof initial>> = {}) {
  return { ...initial(), ...changes };
}

function initial() {
  return createChromeSession().getState();
}

describe("chromeGeometryOf", () => {
  it("is where the chrome leaves the map free: its layout, its size and the panel's far edge", () => {
    const geometry = chromeGeometryOf(
      stateWith({
        layout: "panel",
        width: 1280,
        height: 720,
        panelEdge: 412,
      }),
    );

    expect(geometry).toEqual({
      layout: "panel",
      viewport: { width: 1280, height: 720 },
      panelEdge: 412,
      toolbarTop: null,
      topStartBottom: null,
      endStackEdge: null,
    });
  });

  it("carries the top of the Draw toolbar, so a fit keeps clear of it", () => {
    expect(chromeGeometryOf(stateWith({ toolbarTop: 640 }))).toMatchObject({
      toolbarTop: 640,
    });
  });

  it("carries the measured edges of the top-start and end-stack chrome, so a fit keeps clear of them", () => {
    expect(
      chromeGeometryOf(stateWith({ topStartBottom: 198, endStackEdge: 60 })),
    ).toMatchObject({ topStartBottom: 198, endStackEdge: 60 });
  });

  it("is the narrow-screen sheet, with no edge, before the first measurement", () => {
    expect(chromeGeometryOf(initial())).toMatchObject({
      layout: "sheet",
      panelEdge: null,
    });
  });
});

describe("endStackHeightOf", () => {
  it("judges the zoom group by the height without status messages first", () => {
    expect(
      endStackHeightOf(
        stateWith({ endStackMaxHeight: 200, endStackZoomHeight: 300 }),
      ),
    ).toBe(300);
  });

  it("falls back to the stack's own height", () => {
    expect(
      endStackHeightOf(
        stateWith({ endStackMaxHeight: 200, endStackZoomHeight: null }),
      ),
    ).toBe(200);
  });

  it("has no limit before the first measurement", () => {
    expect(
      endStackHeightOf(
        stateWith({ endStackMaxHeight: null, endStackZoomHeight: null }),
      ),
    ).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("readoutFor", () => {
  it("shows the coordinates and the zoom for a fine pointer in the panel layout", () => {
    expect(readoutFor("panel", true, LATLNG)).toEqual({
      latlng: LATLNG,
      showZoom: true,
    });
  });

  it("keeps the coordinates but not the zoom in the sheet layout", () => {
    expect(readoutFor("sheet", true, LATLNG)).toEqual({
      latlng: LATLNG,
      showZoom: false,
    });
  });

  it("shows neither without a fine pointer", () => {
    expect(readoutFor("panel", false, LATLNG)).toEqual({
      latlng: null,
      showZoom: false,
    });
  });
});

describe("sheetFeedOf", () => {
  it("feeds the sheet the layout, the chrome's height and where to publish its edges", () => {
    const session = createChromeSession();
    const feed = sheetFeedOf(
      session,
      stateWith({ layout: "panel", height: 600 }),
    );

    expect(feed).toEqual({
      layout: "panel",
      viewportHeight: 600,
      publishSheetTop: session.publishSheetTop,
      publishSheetDrag: session.publishSheetDrag,
      publishSheetDetent: session.publishSheetDetent,
      publishPanelEdge: session.publishPanelEdge,
    });
  });

  it("publishes to the session it was given", () => {
    const session = createChromeSession();
    const publish = vi.spyOn(session, "publishPanelEdge");

    sheetFeedOf(session, session.getState()).publishPanelEdge(300);

    expect(publish).toHaveBeenCalledWith(300);
  });
});
