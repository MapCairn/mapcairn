// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMapAdapter,
  FakeMapHost,
  FakeMessageCatalogue,
  type LatLng,
} from "@mapcairn/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useContext, useMemo } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFocusTargets } from "../../chrome/focusTargets";
import { testMapContext } from "../../chrome/MapChrome/chromeTestHarness";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { MapContext } from "../../host";
import { landmarkName } from "../../host/useLandmarkName";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider, useMessages } from "../../services";
import { LiveRegionProvider } from "../../ui/LiveRegion";
import { useDraw } from "../sessionHooksHarness";
import { DrawToolbar } from "./DrawToolbar";
import { elementHost } from "./DrawToolbar.css";
import { drawToolbarContent } from "./drawToolbarContent";
import type { UseDraw } from "./useDraw";

const CENTRE: LatLng = { lat: 48.8566, lng: 2.3522 };
const p = (lng: number, lat: number): LatLng => ({ lat, lng });

const OPTIONS = {
  basemap: {
    id: "x",
    name: "X",
    source: { kind: "vector", styleUrl: "https://x.test/style" },
    minZoom: 0,
    maxZoom: 20,
    thumbnail: "",
    attribution: [],
    appearance: "light",
  } as const,
  reducedMotion: true,
  view: { center: CENTRE, zoom: 14, bearing: 0 },
};

let drawApi: UseDraw;
let adapter: FakeMapAdapter;
const onDone = vi.fn();
const onOpenShapes = vi.fn();
const focusMap = vi.fn();
const focus = createFocusTargets(() => focusMap());

interface HarnessProps {
  readonly onDoneProp?: () => void;
}

/** Plays the chrome's part: words the toolbar and reads the page's direction, as `MountedChrome` does. */
function Harness({ onDoneProp = onDone }: HarnessProps) {
  const api = useDraw({
    units: "metric",
    active: true,
    getAdapter: () => adapter,
  });
  drawApi = api;
  const messages = useMessages();
  const label = useContext(MapContext)?.label;
  const content = useMemo(
    () =>
      drawToolbarContent(
        messages,
        landmarkName(messages, "tools.draw.region", label),
      ),
    [messages, label],
  );
  return (
    <DrawToolbar
      focus={focus}
      content={content}
      messages={messages}
      direction={useReadingDirection()}
      draw={api}
      onDone={onDoneProp}
      onOpenShapes={onOpenShapes}
    />
  );
}

async function renderToolbar(services = createFakeServices(), label?: string) {
  adapter = new FakeMapAdapter();
  await adapter.mount(new FakeMapHost(), OPTIONS);
  const tree = (props: HarnessProps) => (
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <MapContext.Provider value={testMapContext({ label })}>
          <Harness {...props} />
        </MapContext.Provider>
      </LiveRegionProvider>
    </ServicesProvider>
  );
  const view = render(tree({}));
  await drawn();
  return {
    ...view,
    services,
    rerenderWith: (props: HarnessProps) => view.rerender(tree(props)),
  };
}

/** The toolbar and the switch it draws a microtask later. */
async function drawn() {
  await screen.findByRole("toolbar", { name: "Draw" });
  await screen.findByRole("radiogroup", { name: "Shape to draw" });
}

function draw(...points: LatLng[]) {
  for (const point of points) {
    act(() => drawApi.addPoint(point));
  }
}

const TRIANGLE = [p(2.35, 48.85), p(2.36, 48.85), p(2.35, 48.86)];

const button = (name: string) => screen.getByRole("button", { name });

beforeEach(() => {
  onDone.mockReset();
  onOpenShapes.mockReset();
  focusMap.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DrawToolbar", () => {
  it("draws the private element, whose own box has no layout, in a landmark named Drawing", async () => {
    await renderToolbar();

    const region = screen.getByRole("region", { name: "Drawing" });
    const host = region.parentElement;
    expect(host?.localName).toMatch(/^mapcairn-draw-\d+$/);
    expect(host?.className).toBe(elementHost);
    expect(region).toHaveAttribute("data-chrome", "draw-toolbar");
    expect(screen.getByRole("toolbar", { name: "Draw" })).toBe(
      screen.getByTestId("draw-toolbar"),
    );
  });

  it("names the landmark with the map's label, so two maps have two", async () => {
    await renderToolbar(createFakeServices(), "Trail");

    expect(
      screen.getByRole("region", { name: "Drawing (Trail)" }),
    ).toBeInTheDocument();
  });

  it("draws nothing until the private elements have arrived, then draws", async () => {
    const state = vi
      .spyOn(privateElements, "state")
      .mockReturnValue({ status: "loading" });
    adapter = new FakeMapAdapter();
    await adapter.mount(new FakeMapHost(), OPTIONS);
    const services = createFakeServices();
    const tree = () => (
      <ServicesProvider services={services}>
        <LiveRegionProvider>
          <Harness />
        </LiveRegionProvider>
      </ServicesProvider>
    );
    const { rerender } = render(tree());

    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.queryByTestId("draw-toolbar")).toBeNull();

    state.mockRestore();
    rerender(tree());
    await drawn();
    expect(screen.getByRole("region", { name: "Drawing" })).toBeTruthy();
  });

  it("moves focus to the shape type on mount", async () => {
    await renderToolbar();

    await waitFor(() =>
      expect(screen.getByRole("radio", { name: "Polygon" })).toHaveFocus(),
    );
  });

  it("changes what is drawn from the shape switch, and its hint follows", async () => {
    await renderToolbar();

    fireEvent.click(screen.getByRole("radio", { name: "Circle" }));

    expect(drawApi.mode).toBe("circle");
    await waitFor(() =>
      expect(
        screen
          .getByRole("radio", { name: "Circle" })
          .getAttribute("aria-checked"),
      ).toBe("true"),
    );
    expect(screen.getByText(/set the radius/)).toBeInTheDocument();
  });

  it("asks the catalogue for the hint of the mode, by key", async () => {
    const { services } = await renderToolbar();

    expect(services.fakes.messages.calls).toContainEqual({
      key: "draw.hint.polygon",
      params: {},
    });
  });

  it("hands the switch the page's reading direction", async () => {
    document.documentElement.setAttribute("dir", "rtl");
    try {
      const { unmount } = await renderToolbar();
      expect(
        screen.getByRole("radiogroup", { name: "Shape to draw" }),
      ).toHaveAttribute("dir", "rtl");
      unmount();
    } finally {
      document.documentElement.removeAttribute("dir");
    }
  });

  it("shows the name and measures of the shape being drawn", async () => {
    await renderToolbar();
    expect(screen.getByTestId("draw-status")).toHaveTextContent(
      "Nothing drawn yet",
    );
    expect(screen.queryByTestId("draw-measure")).toBeNull();

    draw(...TRIANGLE);

    expect(screen.getByTestId("draw-status")).toHaveTextContent(
      "Polygon 1, 3 points",
    );
    expect(screen.getByTestId("draw-measure").textContent).toMatch(/ha|m²/);
  });

  describe("the buttons", () => {
    it("adds a point at the map centre", async () => {
      await renderToolbar();

      fireEvent.click(button("Add point at map centre"));

      expect(drawApi.draft?.vertices).toHaveLength(1);
    });

    it("moves the selected point instead once one is selected", async () => {
      await renderToolbar();
      draw(...TRIANGLE);
      fireEvent.click(button("Finish"));
      fireEvent.click(button("Next point"));
      expect(button("Move point to map centre")).toBeInTheDocument();

      adapter.setView({ center: p(2.5, 48.9) });
      fireEvent.click(button("Move point to map centre"));

      expect(drawApi.shapes[0]?.vertices[0]?.lng).toBeCloseTo(2.5, 4);
    });

    it("undoes and redoes, disabled when there is nothing to do", async () => {
      await renderToolbar();
      expect(button("Undo")).toHaveAttribute("aria-disabled", "true");
      expect(button("Redo")).toHaveAttribute("aria-disabled", "true");
      draw(...TRIANGLE.slice(0, 2));
      expect(button("Undo")).not.toHaveAttribute("aria-disabled");

      fireEvent.click(button("Undo"));
      expect(drawApi.draft?.vertices).toHaveLength(1);
      expect(button("Redo")).not.toHaveAttribute("aria-disabled");
      fireEvent.click(button("Redo"));

      expect(drawApi.draft?.vertices).toHaveLength(2);
    });

    it("is one button for Finish and Done, which calls onDone only when no shape is being drawn", async () => {
      await renderToolbar();
      const primary = screen.getByTestId("draw-done");
      expect(primary).toHaveTextContent("Done");
      fireEvent.click(primary);
      expect(onDone).toHaveBeenCalledTimes(1);

      draw(...TRIANGLE);
      expect(screen.getByTestId("draw-done")).toBe(primary);
      expect(primary).toHaveTextContent("Finish");
      fireEvent.click(primary);

      expect(drawApi.draft).toBeNull();
      expect(primary).toHaveTextContent("Done");
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("is one button for Cancel and Delete, disabled until there is a shape", async () => {
      await renderToolbar();
      const remove = screen.getByTestId("draw-remove");
      expect(remove).toHaveAttribute("aria-disabled", "true");
      fireEvent.click(remove);
      draw(...TRIANGLE);
      expect(remove).toHaveAccessibleName("Cancel shape");
      fireEvent.click(remove);
      expect(drawApi.shapes).toEqual([]);

      draw(...TRIANGLE);
      fireEvent.click(button("Finish"));
      expect(remove).toHaveAccessibleName("Delete shape");
      fireEvent.click(remove);

      expect(drawApi.shapes).toEqual([]);
    });

    it("opens the list of shapes", async () => {
      await renderToolbar();

      fireEvent.click(button("Shapes and export"));

      expect(onOpenShapes).toHaveBeenCalledTimes(1);
    });

    it("uses the callbacks of the latest render", async () => {
      const first = vi.fn();
      const second = vi.fn();
      const { rerenderWith } = await renderToolbar();
      rerenderWith({ onDoneProp: first });
      rerenderWith({ onDoneProp: second });

      fireEvent.click(button("Done"));

      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);
    });
  });

  describe("the selected shape's group", () => {
    async function withTriangle() {
      await renderToolbar();
      draw(...TRIANGLE);
      fireEvent.click(button("Finish"));
    }

    it("appears for a finished line or polygon, named by the shape and its points", async () => {
      await withTriangle();
      const group = screen.getByTestId("draw-selected-group");
      expect(screen.getByRole("group", { name: /Polygon 1, 3 points/ })).toBe(
        group,
      );

      fireEvent.click(button("Next point"));

      expect(screen.getByTestId("draw-selected-label")).toHaveTextContent(
        "Polygon 1, point 1 of 3",
      );
    });

    it("steps back and forward through the points", async () => {
      await withTriangle();

      fireEvent.click(button("Previous point"));
      expect(drawApi.selection?.vertex).toBe(2);
      fireEvent.click(button("Next point"));

      expect(drawApi.selection?.vertex).toBe(0);
    });

    it("disables adding and removing a point until one is selected", async () => {
      await renderToolbar();
      draw(p(2.35, 48.85), p(2.36, 48.85), p(2.36, 48.86), p(2.35, 48.86));
      fireEvent.click(button("Finish"));
      expect(button("Remove point")).toHaveAttribute("aria-disabled", "true");
      fireEvent.click(button("Remove point"));
      expect(drawApi.shapes[0]?.vertices).toHaveLength(4);

      fireEvent.click(button("Next point"));

      expect(button("Remove point")).not.toHaveAttribute("aria-disabled");
      fireEvent.click(button("Remove point"));
      expect(drawApi.shapes[0]?.vertices).toHaveLength(3);
    });

    it("inserts a point after the selected one at the map centre", async () => {
      await withTriangle();
      fireEvent.click(button("Next point"));

      fireEvent.click(button("Add point after this one at map centre"));

      expect(drawApi.shapes[0]?.vertices).toHaveLength(4);
    });

    it("shows a circle's radius buttons, each acting on the radius", async () => {
      await renderToolbar();
      fireEvent.click(screen.getByRole("radio", { name: "Circle" }));
      draw(p(2.3, 48.85), p(2.31, 48.85));
      const before = drawApi.shapes[0]?.radiusMetres ?? 0;

      fireEvent.click(button("Larger radius"));
      expect(drawApi.shapes[0]?.radiusMetres).toBeCloseTo(before * 1.1, 3);
      fireEvent.click(button("Smaller radius"));
      expect(drawApi.shapes[0]?.radiusMetres).toBeCloseTo(before, 3);
      adapter.setView({ center: p(2.35, 48.85) });
      fireEvent.click(button("Set radius to map centre"));

      expect(drawApi.shapes[0]?.radiusMetres).toBeGreaterThan(before * 3);
    });

    it("has no group for a point shape", async () => {
      await renderToolbar();
      fireEvent.click(screen.getByRole("radio", { name: "Point" }));
      draw(CENTRE);
      expect(screen.queryByTestId("draw-selected-group")).toBeNull();
      expect(button("Add point at map centre")).toBeInTheDocument();

      act(() => drawApi.select(drawApi.shapes[0]?.id ?? ""));

      expect(button("Move point to map centre")).toBeInTheDocument();
      expect(screen.queryByTestId("draw-selected-group")).toBeNull();
      expect(screen.getByText(/Drag a point to move it/)).toBeInTheDocument();
    });

    it("tells the person when an edit made the shape invalid", async () => {
      await renderToolbar();
      draw(p(0, 0), p(2, 0), p(2, 2), p(0, 2));
      fireEvent.click(button("Finish"));
      expect(screen.queryByTestId("draw-issue")).toBeNull();
      fireEvent.click(button("Next point"));
      fireEvent.click(button("Next point"));
      fireEvent.click(button("Next point"));

      act(() => drawApi.moveSelectedTo(p(-3, 1)));

      expect(screen.getByTestId("draw-issue")).toHaveTextContent("cross");
    });
  });

  describe("keys", () => {
    function press(target: Element, init: KeyboardEventInit): KeyboardEvent {
      const event = new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        ...init,
      });
      act(() => {
        target.dispatchEvent(event);
      });
      return event;
    }

    it("undoes with Control and Z from anywhere in the toolbar, and with Command and Z", async () => {
      await renderToolbar();
      draw(...TRIANGLE);

      const control = press(button("Add point at map centre"), {
        key: "z",
        ctrlKey: true,
      });
      expect(control.defaultPrevented).toBe(true);
      expect(drawApi.draft?.vertices).toHaveLength(2);

      const command = press(button("Shapes and export"), {
        key: "z",
        metaKey: true,
      });
      expect(command.defaultPrevented).toBe(true);
      expect(drawApi.draft?.vertices).toHaveLength(1);
    });

    it("steps back with Escape, and leaves Escape alone when there is nothing to step back from", async () => {
      await renderToolbar();
      draw(...TRIANGLE.slice(0, 2));

      const first = press(button("Undo"), { key: "Escape" });
      expect(first.defaultPrevented).toBe(true);
      expect(drawApi.draft).toBeNull();

      const second = press(button("Undo"), { key: "Escape" });
      expect(second.defaultPrevented).toBe(false);
    });

    it("moves the selected point with the arrow keys from inside the group", async () => {
      await renderToolbar();
      draw(...TRIANGLE);
      fireEvent.click(button("Finish"));
      fireEvent.click(button("Next point"));
      const before = adapter.project(drawApi.shapes[0]?.vertices[0] as LatLng);

      const event = press(button("Next point"), { key: "ArrowRight" });

      const after = adapter.project(drawApi.shapes[0]?.vertices[0] as LatLng);
      expect(event.defaultPrevented).toBe(true);
      expect(after.x - before.x).toBeCloseTo(8, 3);
    });

    it("removes the selected point with Delete, and steps with the bracket keys", async () => {
      await renderToolbar();
      draw(p(2.35, 48.85), p(2.36, 48.85), p(2.36, 48.86), p(2.35, 48.86));
      fireEvent.click(button("Finish"));
      fireEvent.click(button("Next point"));

      press(button("Next point"), { key: "]" });
      expect(drawApi.selection?.vertex).toBe(1);
      press(button("Next point"), { key: "Delete" });

      expect(drawApi.shapes[0]?.vertices).toHaveLength(3);
    });

    it("leaves the arrow keys to the shape switch", async () => {
      await renderToolbar();
      draw(...TRIANGLE);
      fireEvent.click(button("Finish"));
      fireEvent.click(button("Next point"));
      const before = drawApi.shapes[0]?.vertices[0];

      press(screen.getByRole("radio", { name: "Polygon" }), {
        key: "ArrowRight",
      });

      expect(drawApi.shapes[0]?.vertices[0]).toEqual(before);
    });
  });

  describe("focus return", () => {
    it("registers its Shapes button, so closing the sheet puts focus back on it", async () => {
      await renderToolbar();
      screen.getByRole("radio", { name: "Polygon" }).focus();

      act(() => focus.restore("draw-shapes"));

      expect(button("Shapes and export")).toHaveFocus();
      expect(focusMap).not.toHaveBeenCalled();
    });

    it("lets go of the Shapes button when the toolbar leaves, so focus goes to the map", async () => {
      const { rerender } = await renderToolbar();
      rerender(
        <ServicesProvider services={createFakeServices()}>
          {null}
        </ServicesProvider>,
      );
      expect(screen.queryByTestId("draw-toolbar")).toBeNull();

      act(() => focus.restore("draw-shapes"));

      expect(focusMap).toHaveBeenCalledTimes(1);
    });
  });

  describe("copy", () => {
    it("asks the catalogue by key for its labels, the shape's name and the status line", async () => {
      const messages = new FakeMessageCatalogue({
        language: "af",
        overrides: {
          "tools.draw.undo": "Ontdoen",
          "tools.draw.mode.circle": "Sirkel",
          "draw.shapeLabel.polygon": "Veelhoek {serial}",
          "tools.draw.status.drawing":
            "{label}, {count} punt|{label}, {count} punte",
        },
      });
      await renderToolbar(createFakeServices({ messages }));

      draw(...TRIANGLE.slice(0, 2));

      expect(screen.getByRole("button", { name: "Ontdoen" })).toBeTruthy();
      expect(screen.getByRole("radio", { name: "Sirkel" })).toBeTruthy();
      expect(screen.getByTestId("draw-status")).toHaveTextContent(
        "Veelhoek 1, 2 punte",
      );
      const asked = messages.calls.map((call) => call.key);
      expect(asked).toEqual(
        expect.arrayContaining([
          "tools.draw.region",
          "tools.draw.shapeToDraw",
          "draw.shapeLabel.polygon",
          "tools.draw.status.drawing",
          "tools.draw.finish",
        ]),
      );
      expect(
        messages.calls
          .filter((call) => call.key === "tools.draw.status.drawing")
          .at(-1)?.params,
      ).toEqual({ label: "Veelhoek 1", count: 2 });
    });
  });

  it("does not draw the element again when it renders with equal inputs", async () => {
    const loaded = privateElements.state();
    const tag = loaded.status === "ready" ? loaded.value.draw : "";
    const prototype = customElements.get(tag)?.prototype as {
      render: () => unknown;
    };
    const drawing = vi.spyOn(prototype, "render");
    const { rerenderWith } = await renderToolbar();
    const first = drawing.mock.calls.length;

    rerenderWith({});
    rerenderWith({});

    expect(drawing.mock.calls.length).toBe(first);
    draw(...TRIANGLE.slice(0, 1));
    expect(drawing.mock.calls.length).toBeGreaterThan(first);
  });
});
