// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  DEFAULT_FAKE_VIEW,
  type DrawShape,
  editHandlesFor,
  FAKE_VECTOR_BASEMAP,
  FakeMapAdapter,
  type LayerGeometry,
  SAMPLE_FEED_LAYER,
  type ViewState,
} from "@mapcairn/core";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ChromeLayoutProvider } from "../chrome/layoutContext";
import {
  testChromeLayout,
  testMapContext,
} from "../chrome/MapChrome/chromeTestHarness";
import { MapContext, type MapContextValue } from "../host";
import { SelectionProvider } from "../layers";
import type { SelectedEntry } from "../layers/selectionResolve";
import type { FeatureSelectionState } from "../layers/useFeatureSelection";
import { privateElements } from "../lit/privateElements";
import { ToolOverlays, type ToolOverlaysProps } from "./ToolOverlays";

beforeAll(async () => {
  await privateElements.define();
});

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("dir");
});

const NOTHING: ToolOverlaysProps = {
  selected: null,
  drawn: null,
  accuracy: null,
  measure: null,
  directions: { stops: [], showCrosshair: false },
  pin: null,
};

const POINT = { lat: 10, lng: 20 };
const POINT_GEOMETRY: LayerGeometry = { type: "Point", coordinates: [20, 10] };

/** The overlays inside a map context, as a tree React can render again. */
function overlays(
  props: Partial<ToolOverlaysProps>,
  context: Partial<MapContextValue> = {},
) {
  return (
    <ChromeLayoutProvider
      value={testChromeLayout({ viewport: { width: 390, height: 800 } })}
    >
      <MapContext.Provider value={testMapContext(context)}>
        <ToolOverlays {...NOTHING} {...props} />
      </MapContext.Provider>
    </ChromeLayoutProvider>
  );
}

describe("ToolOverlays", () => {
  it("hands the element the pin and the directions stops it was given", () => {
    render(
      overlays({
        pin: POINT,
        directions: {
          stops: [
            { id: "a", position: POINT },
            { id: "b", position: { lat: 10.5, lng: 20.5 } },
          ],
          showCrosshair: false,
        },
      }),
    );
    expect(screen.getByTestId("pin-marker")).toBeInTheDocument();
    expect(
      screen
        .getAllByTestId("directions-stop")
        .map((stop) => stop.querySelector("text")?.textContent),
    ).toEqual(["A", "B"]);
    expect(screen.queryByTestId("directions-crosshair")).toBeNull();
  });

  it("hands the element the accuracy circle and the measurement", () => {
    render(
      overlays({
        accuracy: { center: POINT, accuracyMetres: 500 },
        measure: {
          points: [POINT, { lat: 10.5, lng: 20.5 }],
          mode: "area",
        },
      }),
    );
    expect(screen.getByTestId("accuracy-circle")).toBeInTheDocument();
    expect(screen.getByTestId("measure-overlay")).toHaveAttribute(
      "data-mode",
      "area",
    );
    expect(screen.getByTestId("centre-crosshair")).toBeInTheDocument();
  });

  it("hands the element the feature whose card is open", () => {
    render(
      overlays({
        selected: { id: "s", geometry: POINT_GEOMETRY, fields: {} },
      }),
    );
    expect(screen.getByTestId("selection-marker")).toBeInTheDocument();
  });

  it("hands the element the drawn shapes, their handles and the hovered handle", () => {
    const shape: DrawShape = {
      id: "shape-1",
      kind: "line",
      label: "Line 1",
      vertices: [POINT, { lat: 10.5, lng: 20.5 }],
      done: true,
    };
    const selection = { shapeId: shape.id, vertex: null };
    render(
      overlays({
        drawn: {
          shapes: [shape],
          selection,
          handles: editHandlesFor([shape], selection),
          hoveredHandle: "shape-1:v:0",
        },
      }),
    );
    expect(screen.getByTestId("draw-overlay")).toBeInTheDocument();
    expect(screen.getAllByTestId("draw-shape")).toHaveLength(1);
    expect(
      screen
        .getAllByTestId("draw-handle")
        .find((handle) => handle.getAttribute("data-hovered") === "true")
        ?.getAttribute("data-handle-id"),
    ).toBe("shape-1:v:0");
  });

  it("marks the selected set from the selection the page keeps, and nothing without one", async () => {
    const adapter = new FakeMapAdapter();
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 800, 600),
    );
    await adapter.mount(document.createElement("div"), {
      view: DEFAULT_FAKE_VIEW,
      basemap: FAKE_VECTOR_BASEMAP,
      reducedMotion: true,
    });
    const position = DEFAULT_FAKE_VIEW.center;
    const entry: SelectedEntry = {
      status: "shown",
      ref: { layerId: SAMPLE_FEED_LAYER.id, featureId: "h" },
      definition: SAMPLE_FEED_LAYER,
      feature: {
        id: "h",
        geometry: { type: "Point", coordinates: [position.lng, position.lat] },
        fields: {},
      },
    };
    const selection: FeatureSelectionState = {
      entries: [entry],
      limit: 200,
      selecting: false,
      setSelecting: () => undefined,
      toggle: () => undefined,
      add: () => undefined,
      remove: () => undefined,
      clear: () => undefined,
    };
    const { unmount } = render(
      <SelectionProvider selection={selection}>
        {overlays({}, { adapter })}
      </SelectionProvider>,
    );
    expect(screen.getAllByTestId("selection-highlight")).toHaveLength(1);
    unmount();
    render(overlays({}, { adapter }));
    expect(screen.queryByTestId("selection-highlights")).toBeNull();
  });

  it("places the pin again as the view changes, as it commits", () => {
    const adapter = new FakeMapAdapter();
    const moved: ViewState = {
      center: { lat: 10, lng: 21 },
      zoom: 6,
      bearing: 0,
    };
    const { rerender } = render(overlays({ pin: POINT }, { adapter }));
    const before = screen.getByTestId("pin-marker").getAttribute("transform");
    adapter.setView(moved);
    rerender(overlays({ pin: POINT }, { adapter, view: moved }));
    expect(screen.getByTestId("pin-marker").getAttribute("transform")).not.toBe(
      before,
    );
  });

  it("takes the pin away when it is cleared", () => {
    const adapter = new FakeMapAdapter();
    const { rerender } = render(overlays({ pin: POINT }, { adapter }));
    rerender(overlays({ pin: null }, { adapter }));
    expect(screen.queryByTestId("pin-marker")).toBeNull();
  });

  it("draws the directions crosshair where a stop added at the map centre will go", () => {
    render(overlays({ directions: { stops: [], showCrosshair: true } }));
    const lines = screen
      .getByTestId("directions-crosshair")
      .querySelectorAll("line");
    // The free centre of an 800 px map with a half-height sheet over it.
    expect(Number(lines[0]?.getAttribute("y1"))).toBe(200);
    expect(Number(lines[1]?.getAttribute("x1"))).toBe(195);
  });

  it("draws the directions crosshair to the left of a right-to-left panel", () => {
    document.documentElement.dir = "rtl";
    render(
      <ChromeLayoutProvider
        value={testChromeLayout({
          layout: "panel",
          viewport: { width: 800, height: 600 },
          panelEdge: 300,
        })}
      >
        <MapContext.Provider value={testMapContext()}>
          <ToolOverlays
            {...NOTHING}
            directions={{ stops: [], showCrosshair: true }}
          />
        </MapContext.Provider>
      </ChromeLayoutProvider>,
    );
    const lines = screen
      .getByTestId("directions-crosshair")
      .querySelectorAll("line");
    expect(Number(lines[1]?.getAttribute("x1"))).toBe(250);
  });

  it("draws nothing before the map has mounted", () => {
    const { container } = render(overlays({ pin: POINT }, { adapter: null }));
    expect(container).toBeEmptyDOMElement();
  });
});
