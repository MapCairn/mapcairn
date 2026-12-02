// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMessageCatalogue,
  type LatLng,
  type UnitSystem,
} from "@mapcairn/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useContext, useMemo } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { testMapContext } from "../../chrome/MapChrome/chromeTestHarness";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { MapContext } from "../../host";
import { landmarkName } from "../../host/useLandmarkName";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider, useMessages } from "../../services";
import { LiveRegionProvider } from "../../ui/LiveRegion";
import { useMeasure } from "../sessionHooksHarness";
import { MeasureToolbar } from "./MeasureToolbar";
import { elementHost } from "./MeasureToolbar.css";
import { measureToolbarContent } from "./measureToolbarContent";
import type { UseMeasure } from "./useMeasure";

const ORIGIN: LatLng = { lat: 0, lng: 0 };
const ONE_DEGREE_EAST: LatLng = { lat: 0, lng: 1 };

let measureApi: UseMeasure;

interface HarnessProps {
  readonly units?: UnitSystem;
  readonly onDone?: () => void;
  readonly onAddPointAtCentre?: () => void;
}

function Harness({
  units = "metric",
  onDone = () => undefined,
  onAddPointAtCentre = () => undefined,
}: HarnessProps) {
  const measure = useMeasure(units);
  measureApi = measure;
  const messages = useMessages();
  const label = useContext(MapContext)?.label;
  const content = useMemo(
    () =>
      measureToolbarContent(
        messages,
        landmarkName(messages, "tools.measure.region", label),
      ),
    [messages, label],
  );
  return (
    <MeasureToolbar
      content={content}
      direction={useReadingDirection()}
      measure={measure}
      onAddPointAtCentre={onAddPointAtCentre}
      onDone={onDone}
    />
  );
}

function renderToolbar(
  props: HarnessProps = {},
  services = createFakeServices(),
  label?: string,
) {
  const tree = (next: HarnessProps) => (
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <MapContext.Provider value={testMapContext({ label })}>
          <Harness {...next} />
        </MapContext.Provider>
      </LiveRegionProvider>
    </ServicesProvider>
  );
  const view = render(tree(props));
  return {
    ...view,
    rerenderWith: (next: HarnessProps) => view.rerender(tree(next)),
  };
}

/** The toolbar and the switch it draws a microtask later. */
async function drawn() {
  const toolbar = await screen.findByRole("toolbar", { name: "Measure" });
  await screen.findByRole("radiogroup", { name: "Measure" });
  return toolbar;
}

const button = (name: string) => screen.getByRole("button", { name });
const readout = () => screen.getByTestId("measure-readout");
const point = (target: LatLng) => act(() => measureApi.addPoint(target));

describe("MeasureToolbar", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("draws the private element, whose own box has no layout, and a landmark named Measurement", async () => {
    renderToolbar();
    await drawn();

    const region = screen.getByRole("region", { name: "Measurement" });
    const host = region.parentElement;
    expect(host?.localName).toMatch(/^mapcairn-measure-\d+$/);
    expect(host?.className).toBe(elementHost);
    expect(region).toHaveAttribute("data-chrome", "measure-toolbar");
  });

  it("names the landmark with the map's label, so two maps have two", async () => {
    renderToolbar({}, createFakeServices(), "Trail");
    await drawn();

    expect(
      screen.getByRole("region", { name: "Measurement (Trail)" }),
    ).toBeInTheDocument();
  });

  it("draws nothing until the private elements have arrived, then draws", async () => {
    const state = vi
      .spyOn(privateElements, "state")
      .mockReturnValue({ status: "loading" });
    const { rerenderWith } = renderToolbar();

    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.queryByTestId("measure-toolbar")).toBeNull();

    state.mockRestore();
    rerenderWith({});
    await drawn();
    expect(screen.getByRole("region", { name: "Measurement" })).toBeTruthy();
  });

  it("has a Distance and Area switch, with Distance chosen first", async () => {
    renderToolbar();
    await drawn();

    const radios = screen.getAllByRole("radio");
    expect(radios.map((radio) => radio.textContent?.trim())).toEqual([
      "Distance",
      "Area",
    ]);
    expect(radios[0]?.getAttribute("aria-checked")).toBe("true");
  });

  it("moves focus to its first button on mount", async () => {
    renderToolbar();
    const toolbar = await drawn();

    await waitFor(() =>
      expect(document.activeElement).toBe(toolbar.querySelector("button")),
    );
  });

  it("shows the readout as plain text, labelled for a screen reader", async () => {
    renderToolbar();
    await drawn();

    expect(readout().textContent).toBe("0 m");
    expect(readout().closest("p")?.textContent).toBe("Total 0 m");
    expect(
      readout().closest("[aria-live], [role=status], [role=alert]"),
    ).toBeNull();
  });

  it("shows the running total as points are added", async () => {
    renderToolbar();
    await drawn();

    await point(ORIGIN);
    expect(readout().textContent).toBe("0 m");
    await point(ONE_DEGREE_EAST);

    expect(readout().textContent).toBe("111 km");
    expect(readout().querySelector("bdi")).toHaveTextContent("111 km");
  });

  it("shows the total in imperial units, and again when the units change", async () => {
    const { rerenderWith } = renderToolbar({ units: "imperial" });
    await drawn();
    await point(ORIGIN);
    await point(ONE_DEGREE_EAST);
    expect(readout().textContent).toBe("69.1 mi");

    rerenderWith({ units: "metric" });

    await waitFor(() => expect(readout().textContent).toBe("111 km"));
  });

  it("disables undo and clear until there is a point, and again once there are none", async () => {
    renderToolbar();
    await drawn();
    expect(button("Undo last point")).toHaveAttribute("aria-disabled", "true");
    expect(button("Clear points")).toHaveAttribute("aria-disabled", "true");

    await point(ORIGIN);
    expect(button("Undo last point")).not.toHaveAttribute("aria-disabled");
    expect(button("Clear points")).not.toHaveAttribute("aria-disabled");

    fireEvent.click(button("Undo last point"));
    await waitFor(() =>
      expect(button("Undo last point")).toHaveAttribute(
        "aria-disabled",
        "true",
      ),
    );
    expect(measureApi.points).toEqual([]);
  });

  it("does not undo or clear with no points", async () => {
    renderToolbar();
    await drawn();
    await point(ORIGIN);
    fireEvent.click(button("Undo last point"));
    await waitFor(() => expect(measureApi.points).toEqual([]));
    const before = measureApi.points;

    fireEvent.click(button("Undo last point"));
    fireEvent.click(button("Clear points"));

    expect(measureApi.points).toBe(before);
  });

  it("undoes the last point", async () => {
    renderToolbar();
    await drawn();
    await point(ORIGIN);
    await point(ONE_DEGREE_EAST);

    fireEvent.click(button("Undo last point"));

    expect(measureApi.points).toEqual([ORIGIN]);
  });

  it("clears every point", async () => {
    renderToolbar();
    await drawn();
    await point(ORIGIN);
    await point(ONE_DEGREE_EAST);

    fireEvent.click(button("Clear points"));

    expect(measureApi.points).toEqual([]);
  });

  it("calls onAddPointAtCentre from the button and onDone from Done, each only for its own", async () => {
    const onAddPointAtCentre = vi.fn();
    const onDone = vi.fn();
    renderToolbar({ onAddPointAtCentre, onDone });
    await drawn();

    fireEvent.click(button("Add point at map centre"));
    expect(onAddPointAtCentre).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();

    fireEvent.click(button("Done"));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onAddPointAtCentre).toHaveBeenCalledTimes(1);
  });

  it("uses the callbacks of the latest render", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerenderWith } = renderToolbar({ onDone: first });
    await drawn();

    rerenderWith({ onDone: second });
    fireEvent.click(button("Done"));

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("switches to area and back from the segmented control", async () => {
    renderToolbar();
    await drawn();

    fireEvent.click(screen.getByRole("radio", { name: "Area" }));
    expect(measureApi.mode).toBe("area");
    await waitFor(() => expect(readout().textContent).toBe("0 m²"));
    expect(
      screen.getByRole("radio", { name: "Area" }).getAttribute("aria-checked"),
    ).toBe("true");

    fireEvent.click(screen.getByRole("radio", { name: "Distance" }));
    expect(measureApi.mode).toBe("distance");
  });

  it("hands the switch the page's reading direction", async () => {
    document.documentElement.setAttribute("dir", "rtl");
    try {
      const { unmount } = renderToolbar();
      await drawn();
      expect(
        screen.getByRole("radiogroup", { name: "Measure" }),
      ).toHaveAttribute("dir", "rtl");
      unmount();
    } finally {
      document.documentElement.removeAttribute("dir");
    }
  });

  it("asks the catalogue for every piece of its text by key", async () => {
    const messages = new FakeMessageCatalogue({
      language: "af",
      overrides: {
        "tools.measure.undo": "Haal laaste punt terug",
        "tools.measure.area": "Oppervlakte",
      },
    });
    renderToolbar({}, createFakeServices({ messages }));
    await drawn();

    expect(button("Haal laaste punt terug")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Oppervlakte" })).toBeTruthy();
    expect(messages.calls.map((call) => call.key)).toEqual(
      expect.arrayContaining([
        "tools.measure.region",
        "tools.measure.label",
        "tools.measure.distance",
        "tools.measure.total",
        "tools.addPointAtCentre",
        "tools.measure.clear",
        "tools.done",
        "tools.measure.hint",
      ]),
    );
  });

  it("does not draw the element again when it renders with equal inputs", async () => {
    const loaded = privateElements.state();
    const tag = loaded.status === "ready" ? loaded.value.measure : "";
    const prototype = customElements.get(tag)?.prototype as {
      render: () => unknown;
    };
    const drawing = vi.spyOn(prototype, "render");
    const { rerenderWith } = renderToolbar();
    await drawn();
    const first = drawing.mock.calls.length;

    rerenderWith({});
    rerenderWith({});

    expect(drawing.mock.calls.length).toBe(first);
    await point(ORIGIN);
    expect(drawing.mock.calls.length).toBeGreaterThan(first);
  });
});
