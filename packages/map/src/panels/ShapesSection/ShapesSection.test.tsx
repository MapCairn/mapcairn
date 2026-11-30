// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMapAdapter,
  FakeMessageCatalogue,
  type FakeServices,
  type LatLng,
  MemorySettingsStore,
  type Services,
} from "@mapcairn/core";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { type ComponentProps, createRef, type Ref } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChromeLayoutProvider } from "../../chrome/layoutContext";
import {
  testChromeLayout,
  testMapContext,
} from "../../chrome/MapChrome/chromeTestHarness";
import { MapContext } from "../../host";
import { FIT_MAX_ZOOM } from "../../layers/reveal";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider } from "../../services";
import { StandInsContext } from "../../services/standIns";
import { type UseDraw, useDraw } from "../../tools/DrawToolbar";
import { LiveRegionProvider } from "../../ui/LiveRegion";
import { ShapesSection } from "./ShapesSection";

const p = (lng: number, lat: number): LatLng => ({ lat, lng });
const TRIANGLE = [p(2.35, 48.85), p(2.36, 48.85), p(2.35, 48.86)];

let drawApi: UseDraw;

afterEach(() => {
  document.documentElement.removeAttribute("dir");
});

function Harness({ headingLevel }: { headingLevel?: 3 | 4 }) {
  const draw = useDraw({
    units: "metric",
    active: true,
    getAdapter: () => null,
  });
  drawApi = draw;
  return (
    <ShapesSection draw={draw} {...(headingLevel ? { headingLevel } : {})} />
  );
}

function renderSection(
  services: FakeServices = createFakeServices(),
  headingLevel?: 3 | 4,
  adapter: FakeMapAdapter | null = null,
) {
  render(
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <MapContext.Provider value={testMapContext({ adapter })}>
          <Harness headingLevel={headingLevel} />
        </MapContext.Provider>
      </LiveRegionProvider>
    </ServicesProvider>,
  );
  return services;
}

const POINTS_FILE = {
  name: "points.geojson",
  text: JSON.stringify({
    type: "MultiPoint",
    coordinates: [
      [2.35, 48.85],
      [2.36, 48.86],
    ],
  }),
};

function finishTriangle() {
  for (const point of TRIANGLE) {
    act(() => drawApi.addPoint(point));
  }
  act(() => drawApi.finish());
}

describe("ShapesSection", () => {
  it("is a region named Shapes with an h3", () => {
    renderSection();
    expect(screen.getByRole("region", { name: "Shapes" })).toBe(
      screen.getByTestId("sheet-section-shapes"),
    );
    expect(
      screen.getByRole("heading", { name: "Shapes", level: 3 }),
    ).toBeInTheDocument();
  });

  it("follows the heading level it is given", () => {
    renderSection(createFakeServices(), 4);
    expect(
      screen.getByRole("heading", { name: "Export", level: 5 }),
    ).toBeInTheDocument();
  });

  it("says nothing is drawn, and has nothing to delete", () => {
    renderSection();
    expect(screen.getByTestId("shapes-empty")).toHaveTextContent(
      "Nothing drawn yet",
    );
    expect(screen.queryByTestId("shapes-list")).toBeNull();
    expect(screen.getByTestId("shapes-delete")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByTestId("shapes-clear")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("lists each shape with its measures, marks the selected one and selects on press", () => {
    renderSection();
    finishTriangle();
    act(() => drawApi.setMode("line"));
    act(() => drawApi.addPoint(p(2.3, 48.8)));
    const list = screen.getByRole("list", { name: "Drawn shapes" });
    const rows = within(list).getAllByTestId("shapes-row");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Polygon 1");
    expect(rows[0]?.textContent).toMatch(/ha|m²/);
    expect(rows[1]).toHaveTextContent("Line 1, unfinished");
    fireEvent.click(within(rows[0] as HTMLElement).getByRole("button"));
    expect(drawApi.selection?.shapeId).toBe(drawApi.shapes[0]?.id);
    expect(
      within(screen.getAllByTestId("shapes-row")[0] as HTMLElement).getByRole(
        "button",
      ),
    ).toHaveAttribute("aria-current", "true");
  });

  it("deletes the selected shape, then all of them", () => {
    renderSection();
    finishTriangle();
    fireEvent.click(screen.getByTestId("shapes-delete"));
    expect(drawApi.shapes).toEqual([]);
    finishTriangle();
    fireEvent.click(screen.getByTestId("shapes-clear"));
    expect(drawApi.shapes).toEqual([]);
  });

  it("exports GeoJSON, CSV and WKT, and says what was saved", async () => {
    const services = renderSection();
    finishTriangle();
    await act(async () => {
      fireEvent.click(screen.getByTestId("shapes-export-geojson"));
    });
    expect(services.fakes.fileSaver.saved[0]?.filename).toBe(
      "mapcairn-shapes.geojson",
    );
    expect(screen.getByTestId("shapes-feedback")).toHaveTextContent(
      "Saved 1 shape as mapcairn-shapes.geojson.",
    );
    await act(async () => {
      fireEvent.click(screen.getByTestId("shapes-export-csv"));
    });
    expect(services.fakes.fileSaver.saved[1]?.filename).toBe(
      "mapcairn-shapes.csv",
    );
    await act(async () => {
      fireEvent.click(screen.getByTestId("shapes-export-wkt"));
    });
    expect(services.fakes.fileSaver.saved[2]?.filename).toBe(
      "mapcairn-shapes.wkt",
    );
    expect(screen.getByTestId("shapes-feedback")).toHaveTextContent(
      "Saved 1 shape as mapcairn-shapes.wkt.",
    );
  });

  it("shows a failed save with its own words", async () => {
    const services = createFakeServices();
    services.fakes.fileSaver.failWith("failed");
    renderSection(services);
    finishTriangle();
    await act(async () => {
      fireEvent.click(screen.getByTestId("shapes-export-geojson"));
    });
    expect(screen.getByTestId("shapes-feedback")).toHaveTextContent(
      "could not be saved",
    );
  });

  it("copies a link with the shapes", async () => {
    const services = renderSection();
    finishTriangle();
    await act(async () => {
      fireEvent.click(screen.getByTestId("shapes-copy-link"));
    });
    expect(services.fakes.clipboard.written[0]).toContain("shapes=");
    expect(screen.getByTestId("shapes-feedback")).toHaveTextContent(
      "Link with shapes copied.",
    );
  });

  it("says plainly that nothing is stored or uploaded, and what a link holds", () => {
    renderSection();
    expect(screen.getByText(/not saved/)).toBeInTheDocument();
    expect(screen.getByText(/nothing is uploaded/)).toBeInTheDocument();
    expect(screen.getByText(/holds them in its address/)).toBeInTheDocument();
  });

  it("imports a file from its button, lists the shapes and fits the map to them", async () => {
    const adapter = new FakeMapAdapter();
    const fit = vi.spyOn(adapter, "fitBounds");
    const services = renderSection(createFakeServices(), undefined, adapter);
    expect(
      screen.getByRole("heading", { name: "Import", level: 4 }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Import GeoJSON, GPX, KML, CSV or WKT",
      }),
    );
    expect(services.fakes.fileOpener.waiting).toBe(true);
    await act(async () => {
      services.fakes.fileOpener.choose(POINTS_FILE);
    });
    expect(screen.getAllByTestId("shapes-row")).toHaveLength(2);
    expect(screen.getByTestId("shapes-import-feedback")).toHaveTextContent(
      "2 shapes imported.",
    );
    expect(fit).toHaveBeenCalledWith(
      { south: 48.85, west: 2.35, north: 48.86, east: 2.36 },
      expect.objectContaining({ maxZoom: FIT_MAX_ZOOM }),
    );
  });

  it("fits imported shapes clear of a right-to-left side panel", async () => {
    document.documentElement.dir = "rtl";
    const adapter = new FakeMapAdapter();
    const fit = vi.spyOn(adapter, "fitBounds");
    const services = createFakeServices();
    render(
      <ServicesProvider services={services}>
        <LiveRegionProvider>
          <ChromeLayoutProvider
            value={testChromeLayout({
              layout: "panel",
              viewport: { width: 800, height: 600 },
              panelEdge: 300,
            })}
          >
            <MapContext.Provider value={testMapContext({ adapter })}>
              <Harness />
            </MapContext.Provider>
          </ChromeLayoutProvider>
        </LiveRegionProvider>
      </ServicesProvider>,
    );
    fireEvent.click(screen.getByTestId("shapes-import"));
    await act(async () => {
      services.fakes.fileOpener.choose(POINTS_FILE);
    });
    expect(fit).toHaveBeenCalledWith(expect.anything(), {
      maxZoom: FIT_MAX_ZOOM,
      padding: { top: 88, right: 332, bottom: 32, left: 80 },
    });
  });

  it("shows why a file was refused, and fits nothing", async () => {
    const adapter = new FakeMapAdapter();
    const fit = vi.spyOn(adapter, "fitBounds");
    const services = renderSection(createFakeServices(), undefined, adapter);
    fireEvent.click(screen.getByTestId("shapes-import"));
    await act(async () => {
      services.fakes.fileOpener.choose({ name: "a.txt", text: "hello" });
    });
    expect(screen.getByTestId("shapes-import-feedback")).toHaveTextContent(
      "This is not GeoJSON",
    );
    expect(fit).not.toHaveBeenCalled();
  });

  it("offers the WKT coordinate order with the import, longitude first until changed", () => {
    renderSection();
    const order = screen.getByRole("combobox", {
      name: "WKT coordinate order",
    });
    expect(order).toHaveValue("lng-lat");
    expect(
      within(order)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Longitude, latitude (default)", "Latitude, longitude"]);
  });

  it("reads a latitude-first WKT file once Latitude, longitude is chosen, and keeps the choice for the next file", async () => {
    const services = renderSection();
    fireEvent.change(
      screen.getByRole("combobox", { name: "WKT coordinate order" }),
      { target: { value: "lat-lng" } },
    );
    for (const name of ["a.wkt", "b.wkt"]) {
      fireEvent.click(screen.getByTestId("shapes-import"));
      await act(async () => {
        services.fakes.fileOpener.choose({ name, text: "POINT (-33.9 151.2)" });
      });
    }
    expect(drawApi.shapes.map((shape) => shape.vertices)).toEqual([
      [p(151.2, -33.9)],
      [p(151.2, -33.9)],
    ]);
    expect(
      screen.getByRole("combobox", { name: "WKT coordinate order" }),
    ).toHaveValue("lat-lng");
  });

  it("says when a file only fits the other order, imports nothing and offers to read it that way", async () => {
    const services = renderSection();
    fireEvent.click(screen.getByTestId("shapes-import"));
    await act(async () => {
      services.fakes.fileOpener.choose({
        name: "a.wkt",
        text: "POINT (-33.9 151.2)",
      });
    });
    expect(drawApi.shapes).toEqual([]);
    expect(screen.getByTestId("shapes-import-feedback")).toHaveTextContent(
      "The first position is outside the world as longitude, latitude, but it fits as latitude, longitude.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "No shapes imported. The first position is outside the world",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Read as latitude, longitude" }),
    );
    expect(drawApi.shapes.map((shape) => shape.vertices)).toEqual([
      [p(151.2, -33.9)],
    ]);
    expect(
      screen.getByRole("combobox", { name: "WKT coordinate order" }),
    ).toHaveValue("lat-lng");
    expect(screen.getByTestId("shapes-import-feedback")).toHaveTextContent(
      "1 shape imported.",
    );
    expect(
      screen.queryByRole("button", { name: /^Read as/ }),
    ).not.toBeInTheDocument();
  });

  async function showHint(services: FakeServices) {
    fireEvent.click(screen.getByTestId("shapes-import"));
    await act(async () => {
      services.fakes.fileOpener.choose({
        name: "a.wkt",
        text: "POINT (-33.9 151.2)",
      });
    });
  }

  it("moves focus to the order select when the re-read button goes, so focus is not lost", async () => {
    const services = renderSection();
    await showHint(services);
    const button = screen.getByRole("button", {
      name: "Read as latitude, longitude",
    });
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toBe(
      screen.getByRole("combobox", { name: "WKT coordinate order" }),
    );
  });

  it("drops the hint and its button when the order is changed by hand, and forgets the file", async () => {
    const services = renderSection();
    await showHint(services);
    fireEvent.change(
      screen.getByRole("combobox", { name: "WKT coordinate order" }),
      { target: { value: "lat-lng" } },
    );
    expect(screen.queryByTestId("shapes-import-feedback")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Read as/ })).toBeNull();
    let bounds: unknown;
    act(() => {
      bounds = drawApi.rereadImport("lat-lng");
    });
    expect(bounds).toBeNull();
    expect(drawApi.shapes).toEqual([]);
  });

  it("forgets the offered file once the shapes change", async () => {
    const services = renderSection();
    await showHint(services);
    finishTriangle();
    expect(screen.queryByRole("button", { name: /^Read as/ })).toBeNull();
    const before = drawApi.shapes.length;
    act(() => {
      drawApi.rereadImport("lat-lng");
    });
    expect(drawApi.shapes).toHaveLength(before);
  });

  it("forgets the offered file when the next file cannot be opened", async () => {
    const services = renderSection();
    await showHint(services);
    services.fakes.fileOpener.failWith("unsupported");
    await act(async () => {
      fireEvent.click(screen.getByTestId("shapes-import"));
    });
    expect(screen.queryByRole("button", { name: /^Read as/ })).toBeNull();
    let bounds: unknown;
    act(() => {
      bounds = drawApi.rereadImport("lat-lng");
    });
    expect(bounds).toBeNull();
    expect(drawApi.shapes).toEqual([]);
  });

  it("keeps the chosen order and reads nothing when no file was offered", () => {
    renderSection();
    let bounds: unknown;
    act(() => {
      bounds = drawApi.rereadImport("lat-lng");
    });
    expect(bounds).toBeNull();
    expect(drawApi.wktAxisOrder).toBe("lat-lng");
    expect(drawApi.shapes).toEqual([]);
  });

  it("offers no other order for a file that fits the order in use", async () => {
    const services = renderSection();
    fireEvent.click(screen.getByTestId("shapes-import"));
    await act(async () => {
      services.fakes.fileOpener.choose({ name: "a.wkt", text: "POINT (2 48)" });
    });
    expect(screen.queryByRole("button", { name: /^Read as/ })).toBeNull();
    expect(drawApi.shapes).toHaveLength(1);
  });

  it("has no Import control when the host offers no file opener", () => {
    renderSection(createFakeServices({ fileOpener: undefined }));
    expect(screen.queryByRole("heading", { name: "Import" })).toBeNull();
    expect(
      screen.queryByRole("combobox", { name: "WKT coordinate order" }),
    ).toBeNull();
    expect(screen.queryByTestId("shapes-import")).toBeNull();
    expect(screen.getByTestId("shapes-export-csv")).toBeInTheDocument();
  });

  it("imports without a map, as during start-up", async () => {
    const services = renderSection();
    fireEvent.click(screen.getByTestId("shapes-import"));
    await act(async () => {
      services.fakes.fileOpener.choose(POINTS_FILE);
    });
    expect(screen.getAllByTestId("shapes-row")).toHaveLength(2);
  });
});

describe("ShapesSection hand-offs to its element", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function Part({
    headingRef,
    headingLevel,
  }: {
    headingRef?: Ref<HTMLHeadingElement>;
    headingLevel?: 3 | 4;
  }) {
    const draw = useDraw({
      units: "metric",
      active: true,
      getAdapter: () => null,
    });
    drawApi = draw;
    return (
      <ShapesSection
        draw={draw}
        headingRef={headingRef}
        {...(headingLevel ? { headingLevel } : {})}
      />
    );
  }

  function renderPart(
    props: ComponentProps<typeof Part> = {},
    options: {
      services?: FakeServices;
      standIns?: ReadonlySet<keyof Services>;
    } = {},
  ) {
    const services = options.services ?? createFakeServices();
    const wrap = (next: ComponentProps<typeof Part>) => (
      <ServicesProvider services={services}>
        <StandInsContext.Provider value={options.standIns ?? new Set()}>
          <LiveRegionProvider>
            <Part {...next} />
          </LiveRegionProvider>
        </StandInsContext.Provider>
      </ServicesProvider>
    );
    const view = render(wrap(props));
    return {
      services,
      ...view,
      rerenderWith: (next: ComponentProps<typeof Part>) =>
        view.rerender(wrap(next)),
    };
  }

  it("follows the heading level it is given, and when it changes", () => {
    const { rerenderWith } = renderPart({ headingLevel: 4 });
    expect(
      screen.getByRole("heading", { name: "Shapes", level: 4 }),
    ).toBeInTheDocument();

    rerenderWith({ headingLevel: 3 });

    expect(
      screen.getByRole("heading", { name: "Shapes", level: 3 }),
    ).toBeInTheDocument();
  });

  it("speaks the catalogue's language, in the section, the rows and the measures", () => {
    const messages = new FakeMessageCatalogue({
      overrides: {
        "panels.shapes.title": "Vorms",
        "panels.shapes.deleteAll": "Vee alles uit",
        "panels.shapes.unfinished": "{label}, onvoltooid",
      },
    });
    renderPart({}, { services: createFakeServices({ messages }) });
    act(() => drawApi.setMode("line"));
    act(() => drawApi.addPoint(p(2.3, 48.8)));

    expect(screen.getByRole("region", { name: "Vorms" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Vee alles uit" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("shapes-row")).toHaveTextContent("onvoltooid");
  });

  it("writes the measures in the units chosen in the settings", () => {
    const measures = (units: "metric" | "imperial") => {
      const { unmount } = renderPart(
        {},
        {
          services: createFakeServices({
            settings: new MemorySettingsStore({ initial: { units } }),
          }),
        },
      );
      finishTriangle();
      const text = screen.getByTestId("shapes-row").textContent;
      unmount();
      return text;
    };

    expect(measures("imperial")).not.toBe(measures("metric"));
  });

  it("gives the sheet the heading to focus, hands over the new one when the level changes, and clears it when it goes", () => {
    const headingRef = createRef<HTMLHeadingElement>();
    const { rerenderWith, unmount } = renderPart({ headingRef });
    expect(headingRef.current).toBe(
      screen.getByRole("heading", { name: "Shapes", level: 3 }),
    );
    headingRef.current?.focus();
    expect(document.activeElement).toBe(headingRef.current);

    rerenderWith({ headingRef, headingLevel: 4 });
    expect(headingRef.current).toBe(
      screen.getByRole("heading", { name: "Shapes", level: 4 }),
    );

    unmount();
    expect(headingRef.current).toBeNull();
  });

  it("does not draw the element again when it re-renders with equal inputs, and does when the words change", () => {
    const loaded = privateElements.state();
    const tag = loaded.status === "ready" ? loaded.value.shapes : "";
    const prototype = customElements.get(tag)?.prototype as {
      render: () => unknown;
    };
    const drawing = vi.spyOn(prototype, "render");
    const { rerenderWith } = renderPart();
    const drawn = drawing.mock.calls.length;

    rerenderWith({});
    rerenderWith({});

    expect(drawing.mock.calls.length).toBe(drawn);
    rerenderWith({ headingLevel: 4 });
    expect(drawing.mock.calls.length).toBeGreaterThan(drawn);
  });

  it("draws nothing until the private elements have arrived, then draws", () => {
    const state = vi
      .spyOn(privateElements, "state")
      .mockReturnValue({ status: "loading" });
    const { rerenderWith } = renderPart();

    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.queryByTestId("shapes-clear")).toBeNull();

    state.mockRestore();
    rerenderWith({});

    expect(screen.getByRole("region", { name: "Shapes" })).toBeInTheDocument();
  });

  it("offers no link and says so in the note when the clipboard or the address only stands in", () => {
    renderPart({}, { standIns: new Set<keyof Services>(["clipboard"]) });

    expect(screen.queryByTestId("shapes-copy-link")).toBeNull();
    expect(screen.getByText(/nothing is uploaded/)).toBeInTheDocument();
    expect(screen.queryByText(/holds them in its address/)).toBeNull();
  });

  it("offers no link when only the address stands in", () => {
    renderPart({}, { standIns: new Set<keyof Services>(["url"]) });

    expect(screen.queryByTestId("shapes-copy-link")).toBeNull();
  });

  it("selects a shape from its row, and marks the row once it is", () => {
    renderPart();
    finishTriangle();
    expect(screen.getByTestId("shapes-delete")).not.toHaveAttribute(
      "aria-disabled",
    );
    act(() => drawApi.deselect());
    expect(screen.getByTestId("shapes-delete")).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    fireEvent.click(
      within(screen.getByTestId("shapes-row")).getByRole("button"),
    );

    expect(drawApi.selection?.shapeId).toBe(drawApi.shapes[0]?.id);
    expect(screen.getByTestId("shapes-delete")).not.toHaveAttribute(
      "aria-disabled",
    );
  });
});

describe("ShapesSection message catalogue", () => {
  it("asks for its words by key", () => {
    const services = renderSection();
    expect(services.fakes.messages.calls.map((call) => call.key)).toEqual(
      expect.arrayContaining([
        "panels.shapes.title",
        "panels.shapes.empty",
        "panels.shapes.deleteSelected",
        "panels.shapes.deleteAll",
        "panels.shapes.exportHeading",
        "panels.shapes.downloadGeoJson",
        "panels.shapes.downloadCsv",
        "panels.shapes.downloadWkt",
        "panels.shapes.copyLink",
        "panels.shapes.storageNote",
      ]),
    );
  });

  it("asks for the list name, and the unfinished label with its parameter", () => {
    const services = renderSection();
    act(() => drawApi.setMode("line"));
    act(() => drawApi.addPoint(p(2.3, 48.8)));
    expect(services.fakes.messages.calls).toEqual(
      expect.arrayContaining([
        { key: "panels.shapes.listLabel", params: {} },
        { key: "panels.shapes.unfinished", params: { label: "Line 1" } },
      ]),
    );
  });

  it("asks for the import words by key when the host can open files", () => {
    const services = renderSection();
    expect(services.fakes.messages.calls.map((call) => call.key)).toEqual(
      expect.arrayContaining([
        "panels.shapes.importHeading",
        "panels.shapes.import",
        "panels.shapes.axisOrderLabel",
        "panels.shapes.axisOrder.lng-lat",
        "panels.shapes.axisOrder.lat-lng",
      ]),
    );
  });
});
