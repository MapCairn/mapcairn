// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createFormatterRegistry,
  FakeMessageCatalogue,
  type LayerDefinition,
  SAMPLE_FEED_LAYER,
  SAMPLE_TIME_LAYER,
  samplePoint,
} from "@mapcairn/core";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { privateElements } from "../lit/privateElements";
import { elementHost } from "../panels/Section/Section.css";
import {
  drawElementsWithEvents,
  drawPendingElements,
} from "../reactElementTestHarness";
import { ServicesProvider } from "../services";
import { LiveRegionProvider } from "../ui/LiveRegion";
import { LayerItem, type LayerItemProps } from "./LayerItem";
import type { LayerItemElement } from "./LayerItemElement";
import * as styles from "./Layers.css";
import type { LayerItemView } from "./layerItemView";
import type { DataLayerState, DataLayers } from "./useDataLayers";

const NOW = Date.UTC(2026, 10, 9, 12);

// The item draws its switch and controls a microtask after its own nodes.
drawElementsWithEvents();
const MINUTE = 60_000;
const SAVABLE: LayerDefinition = { ...SAMPLE_FEED_LAYER, saveFeatures: true };
const FEATURES = [samplePoint("a"), samplePoint("b")];

function layerOf(
  definition: LayerDefinition,
  more: Partial<DataLayerState> = {},
): DataLayerState {
  const features = more.features ?? [];
  return {
    definition,
    enabled: true,
    controls: {},
    status: { kind: "on" },
    features,
    sortId: "",
    sorted: features,
    ...more,
  };
}

function fakeLayers(now: () => number = () => NOW) {
  return {
    now,
    setEnabled: vi.fn(),
    retry: vi.fn(),
    setControl: vi.fn(),
    setSort: vi.fn(),
  };
}

interface Setup {
  readonly layers?: ReturnType<typeof fakeLayers>;
  readonly onShow?: LayerItemProps["onShow"];
  readonly messages?: FakeMessageCatalogue;
}

function setup(layer: DataLayerState, options: Setup = {}) {
  const layers = options.layers ?? fakeLayers();
  const onShow = options.onShow ?? vi.fn();
  const services = createFakeServices({
    messages: options.messages ?? new FakeMessageCatalogue(),
  });
  const formatters = createFormatterRegistry();
  const tree = (
    current: DataLayerState,
    next: ReturnType<typeof fakeLayers>,
  ) => (
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <ul>
          <LayerItem
            layer={current}
            layers={next as unknown as DataLayers}
            formatters={formatters}
            onShow={onShow}
          />
        </ul>
      </LiveRegionProvider>
    </ServicesProvider>
  );
  const view = render(tree(layer, layers));
  drawPendingElements();
  return {
    layers,
    onShow,
    saver: services.fakes.fileSaver,
    rerenderWith: (
      next: DataLayerState,
      nextLayers: ReturnType<typeof fakeLayers> = layers,
    ) => {
      view.rerender(tree(next, nextLayers));
      drawPendingElements();
    },
  };
}

function element(): LayerItemElement {
  const loaded = privateElements.state();
  const tag = loaded.status === "ready" ? loaded.value.layerItem : "";
  return document.querySelector(tag) as LayerItemElement;
}

const polite = () => screen.getByTestId("live-region-polite");
const assertive = () => screen.getByTestId("live-region-assertive");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("LayerItem", () => {
  describe("its place in the list", () => {
    it("is a list item of its own, with the element inside it, so nothing sits between the list and the item", () => {
      setup(layerOf(SAMPLE_FEED_LAYER));

      const item = screen.getByTestId("layer-sample-points");
      expect(item.localName).toBe("li");
      expect(item.className).toBe(styles.layerItem);
      expect(item.parentElement?.localName).toBe("ul");
      expect(item.children).toHaveLength(1);
      expect(item.firstElementChild).toBe(element());
      expect(element().localName).toMatch(/^mapcairn-layer-item-/);
      expect(element().className).toBe(elementHost);
    });

    it("draws the li and nothing in it until the private elements have arrived, then draws", () => {
      const state = vi
        .spyOn(privateElements, "state")
        .mockReturnValue({ status: "loading" });
      const layer = layerOf(SAMPLE_FEED_LAYER);
      const { rerenderWith } = setup(layer);

      expect(screen.getByTestId("layer-sample-points")).toBeEmptyDOMElement();

      state.mockRestore();
      rerenderWith(layer);

      expect(
        screen.getByRole("switch", { name: "Sample points" }),
      ).toBeInTheDocument();
    });
  });

  describe("what it hands the element", () => {
    it("is the view of the layer in the active catalogue, and the page's reading direction and ids", () => {
      document.documentElement.setAttribute("dir", "rtl");
      setup(layerOf(SAMPLE_FEED_LAYER, { enabled: false }));

      const view = element().view as LayerItemView;
      expect(view.name).toBe("Sample points");
      expect(view.enabled).toBe(false);
      expect(element().direction).toBe("rtl");
      expect(element().idPrefix).not.toBe("");
      document.documentElement.removeAttribute("dir");
    });

    it("looks the words up in the catalogue the services give", () => {
      setup(
        layerOf(SAMPLE_FEED_LAYER, {
          status: { kind: "error", error: "network" },
        }),
        {
          messages: new FakeMessageCatalogue({
            overrides: { "layers.tryAgain": "Probeer weer" },
          }),
        },
      );

      expect(
        screen.getByRole("button", { name: "Probeer weer" }),
      ).toBeInTheDocument();
    });

    it("says the device is offline only while it is, in the words of a failure", () => {
      const services = createFakeServices();
      services.fakes.preferences.set({ online: false });
      render(
        <ServicesProvider services={services}>
          <LiveRegionProvider>
            <ul>
              <LayerItem
                layer={layerOf(SAMPLE_FEED_LAYER, {
                  status: { kind: "error", error: "network", offline: true },
                })}
                layers={fakeLayers() as unknown as DataLayers}
                formatters={createFormatterRegistry()}
                onShow={() => {}}
              />
            </ul>
          </LiveRegionProvider>
        </ServicesProvider>,
      );

      expect(
        screen.getByTestId("layer-status-sample-points"),
      ).toHaveTextContent("Could not load. You are offline.");
    });

    it("is the same view while the layer, the words and the range of its controls stand, however the clock moves", () => {
      const layer = layerOf(SAMPLE_TIME_LAYER, {
        controls: { time: "2026-11-09t0600", opacity: "0.8" },
      });
      let now = NOW;
      const { rerenderWith } = setup(layer, { layers: fakeLayers(() => now) });
      const first = element().view;

      now = NOW + MINUTE;
      rerenderWith(layer);
      now = NOW + 20 * MINUTE;
      rerenderWith(layer);

      expect(element().view).toBe(first);
    });

    it("is a new view when the clock moves the newest slot", () => {
      const layer = layerOf(SAMPLE_TIME_LAYER, {
        controls: { time: "2026-11-09t0600", opacity: "0.8" },
      });
      let now = NOW;
      const { rerenderWith } = setup(layer, { layers: fakeLayers(() => now) });
      const first = element().view;

      now = NOW + 30 * MINUTE;
      rerenderWith(layer);

      expect(element().view).not.toBe(first);
      expect(
        screen.getByText(/Newest available: 06:30 UTC/),
      ).toBeInTheDocument();
    });

    it("is a new view when the layer changes", () => {
      const layer = layerOf(SAMPLE_FEED_LAYER);
      const { rerenderWith } = setup(layer);
      const first = element().view;

      rerenderWith({ ...layer, status: { kind: "loading" } });

      expect(element().view).not.toBe(first);
    });

    it("draws the new status when only the layer's status changes", () => {
      const layer = layerOf(SAMPLE_FEED_LAYER);
      const { rerenderWith } = setup(layer);
      expect(
        screen.queryByTestId("layer-status-sample-points"),
      ).not.toBeInTheDocument();

      rerenderWith({ ...layer, status: { kind: "loading" } });

      expect(
        screen.getByTestId("layer-status-sample-points"),
      ).toHaveTextContent("Loading");

      rerenderWith({ ...layer, status: { kind: "error", error: "network" } });

      expect(
        screen.getByRole("button", { name: "Try again" }),
      ).toBeInTheDocument();
    });

    it("does not draw the element again when it re-renders with equal inputs", () => {
      const prototype = Object.getPrototypeOf(
        document.createElement(
          (privateElements.state() as { value: { layerItem: string } }).value
            .layerItem,
        ),
      ) as { render: () => unknown };
      const drawing = vi.spyOn(prototype, "render");
      const layer = layerOf(SAMPLE_FEED_LAYER);
      const { rerenderWith } = setup(layer);
      const drawn = drawing.mock.calls.length;

      rerenderWith(layer);
      rerenderWith(layer);

      expect(drawing.mock.calls.length).toBe(drawn);
    });
  });

  describe("the layer's actions", () => {
    it("turns the layer on and off by its id", () => {
      const { layers } = setup(layerOf(SAMPLE_FEED_LAYER, { enabled: false }));

      screen.getByRole("switch", { name: "Sample points" }).click();

      expect(layers.setEnabled).toHaveBeenCalledExactlyOnceWith(
        "sample-points",
        true,
      );
    });

    it("tries again by the layer's id", () => {
      const { layers } = setup(
        layerOf(SAMPLE_FEED_LAYER, {
          status: { kind: "error", error: "network" },
        }),
      );

      screen.getByRole("button", { name: "Try again" }).click();

      expect(layers.retry).toHaveBeenCalledExactlyOnceWith("sample-points");
    });

    it("sets a control and a sort by the layer's id", () => {
      const features = [samplePoint("a"), samplePoint("b")];
      const { layers } = setup(
        layerOf(SAMPLE_FEED_LAYER, {
          controls: { window: "day", small: "false" },
          features,
          sorted: features,
          sortId: "newest",
        }),
      );

      screen.getByRole("radio", { name: "Hour" }).click();
      screen.getByRole("radio", { name: "Largest" }).click();

      expect(layers.setControl).toHaveBeenCalledExactlyOnceWith(
        "sample-points",
        "window",
        "hour",
      );
      expect(layers.setSort).toHaveBeenCalledExactlyOnceWith(
        "sample-points",
        "largest",
      );
    });

    it("goes to the layers of the latest render", () => {
      const layer = layerOf(SAMPLE_FEED_LAYER, { enabled: false });
      const { layers, rerenderWith } = setup(layer);
      const next = fakeLayers();

      rerenderWith(layer, next);
      screen.getByRole("switch", { name: "Sample points" }).click();

      expect(layers.setEnabled).not.toHaveBeenCalled();
      expect(next.setEnabled).toHaveBeenCalledOnce();
    });

    it("shows the feature of the row pressed, with its layer, in the list's order", () => {
      const features = [samplePoint("a"), samplePoint("b"), samplePoint("c")];
      const sortedFeatures = [features[2], features[0], features[1]] as never;
      const { onShow } = setup(
        layerOf(SAMPLE_FEED_LAYER, {
          features,
          sorted: sortedFeatures,
          sortId: "newest",
        }),
      );

      screen.getAllByTestId("layer-list-row")[0]?.click();

      expect(onShow).toHaveBeenCalledExactlyOnceWith(
        "sample-points",
        features[2],
      );
    });

    it("shows every row after Show all, and a page again once the layer has been turned off and on", () => {
      const many = Array.from({ length: 55 }, (_, index) =>
        samplePoint(`p${index}`),
      );
      const on = layerOf(SAMPLE_FEED_LAYER, {
        features: many,
        sorted: many,
        sortId: "newest",
      });
      const { rerenderWith } = setup(on);
      expect(screen.getAllByTestId("layer-list-row")).toHaveLength(50);

      fireEvent.click(screen.getByRole("button", { name: "Show all 55" }));
      expect(screen.getAllByTestId("layer-list-row")).toHaveLength(55);

      rerenderWith({ ...on, enabled: false });
      rerenderWith(on);

      expect(screen.getAllByTestId("layer-list-row")).toHaveLength(50);
      expect(
        screen.getByRole("button", { name: "Show all 55" }),
      ).toBeInTheDocument();
    });
  });

  describe("choosing a day", () => {
    const timed = (value = "2026-11-09t0530") =>
      layerOf(SAMPLE_TIME_LAYER, { controls: { time: value, opacity: "0.8" } });
    const date = () =>
      screen.getByTestId("layer-control-sample-rain-time-date");
    const time = () =>
      screen.getByTestId("layer-control-sample-rain-time-time");

    it("asks for that day at the time of day shown, and says nothing when the day has it", () => {
      const { layers } = setup(timed());

      fireEvent.input(date(), { target: { value: "2026-11-01" } });

      expect(layers.setControl).toHaveBeenCalledExactlyOnceWith(
        "sample-rain",
        "time",
        "2026-11-01t0530",
      );
      expect(polite()).toBeEmptyDOMElement();
    });

    it("asks for the time as it was requested and announces where the control moved it", async () => {
      const { layers } = setup(timed("2026-11-08t2130"));

      fireEvent.input(date(), { target: { value: "2026-11-09" } });

      expect(layers.setControl).toHaveBeenCalledExactlyOnceWith(
        "sample-rain",
        "time",
        "2026-11-09t2130",
      );
      await waitFor(() =>
        expect(polite()).toHaveTextContent(
          "Time moved to 06:00 UTC on 9 November 2026, the nearest available.",
        ),
      );
    });

    it.each([
      ["emptied", ""],
      ["a year typed so far", "0002-11-09"],
      ["after the newest day", "2026-11-10"],
    ])("does not ask for a day that is %s, and says nothing", (_name, day) => {
      const { layers } = setup(timed("2026-11-09t0600"));

      fireEvent.input(date(), { target: { value: day } });

      expect(layers.setControl).not.toHaveBeenCalled();
      expect(polite()).toBeEmptyDOMElement();
    });

    it("builds the slot on the time shown now, not the one it was first drawn with", () => {
      const { layers, rerenderWith } = setup(timed("2026-11-08t2130"));

      rerenderWith(timed("2026-11-08t0030"));
      fireEvent.input(date(), { target: { value: "2026-11-01" } });

      expect(layers.setControl).toHaveBeenCalledExactlyOnceWith(
        "sample-rain",
        "time",
        "2026-11-01t0030",
      );
    });

    it("measures the days against the clock of the latest render, not the first", () => {
      let now = NOW;
      const layers = fakeLayers(() => now);
      const { rerenderWith } = setup(timed("2026-11-09t0600"), { layers });
      fireEvent.input(date(), { target: { value: "2026-11-10" } });
      expect(layers.setControl).not.toHaveBeenCalled();

      now = Date.UTC(2026, 10, 10, 12);
      rerenderWith(timed("2026-11-09t0600"));
      fireEvent.input(date(), { target: { value: "2026-11-10" } });

      expect(layers.setControl).toHaveBeenCalledExactlyOnceWith(
        "sample-rain",
        "time",
        "2026-11-10t0600",
      );
    });

    it("sets the time chosen as it is, and announces nothing", () => {
      const { layers } = setup(timed("2026-11-09t0600"));

      fireEvent.change(time(), { target: { value: "2026-11-09t0530" } });

      expect(layers.setControl).toHaveBeenCalledExactlyOnceWith(
        "sample-rain",
        "time",
        "2026-11-09t0530",
      );
      expect(polite()).toBeEmptyDOMElement();
    });

    it("is not asked for a day of a control that is not a date and time", () => {
      const { layers } = setup(timed());

      element().changeDay?.("opacity", "2026-11-01");
      element().changeDay?.("missing", "2026-11-01");

      expect(layers.setControl).not.toHaveBeenCalled();
    });
  });

  describe("saving the features", () => {
    const savable = (features = FEATURES) =>
      layerOf(SAVABLE, { features, sorted: features });
    const group = () =>
      screen.getByRole("group", { name: "Save the features of Sample points" });

    it("saves the file of the button pressed, dated by the clock's UTC day, and hands it to the saver", async () => {
      const { saver } = setup(savable());

      fireEvent.click(screen.getByTestId("layer-save-csv-sample-points"));

      await waitFor(() => expect(saver.saved).toHaveLength(1));
      expect(saver.saved[0]?.filename).toBe("sample-points-2026-11-09.csv");
      expect(saver.saved[0]?.mimeType).toBe("text/csv;charset=utf-8");
    });

    it("dates the file by the day it is saved, not the day the item was drawn", async () => {
      let now = Date.UTC(2026, 10, 9, 23, 59);
      const { saver } = setup(savable(), { layers: fakeLayers(() => now) });

      now = Date.UTC(2026, 10, 10, 0, 1);
      fireEvent.click(screen.getByTestId("layer-save-geojson-sample-points"));

      await waitFor(() => expect(saver.saved).toHaveLength(1));
      expect(saver.saved[0]?.filename).toBe("sample-points-2026-11-10.geojson");
    });

    it("saves again for each press: there is no busy state to wait out", async () => {
      const { saver } = setup(savable());

      fireEvent.click(screen.getByTestId("layer-save-geojson-sample-points"));
      fireEvent.click(screen.getByTestId("layer-save-geojson-sample-points"));

      await waitFor(() => expect(saver.saved).toHaveLength(2));
    });

    it("writes the outcome beside the buttons and announces it politely", async () => {
      setup(savable());

      fireEvent.click(screen.getByTestId("layer-save-geojson-sample-points"));

      const status = await screen.findByTestId(
        "layer-save-status-sample-points",
      );
      expect(status).toHaveTextContent("sample-points-2026-11-09.geojson");
      await waitFor(() =>
        expect(polite()).toHaveTextContent("sample-points-2026-11-09.geojson"),
      );
      expect(assertive()).toBeEmptyDOMElement();
    });

    it("writes a failure beside the buttons and announces it assertively", async () => {
      const { saver } = setup(savable());
      saver.failWith("failed");

      fireEvent.click(screen.getByTestId("layer-save-geojson-sample-points"));

      const status = await screen.findByTestId(
        "layer-save-status-sample-points",
      );
      expect(status).toHaveTextContent("could not be saved");
      await waitFor(() =>
        expect(assertive()).toHaveTextContent("could not be saved"),
      );
    });

    it("forgets the outcome once there is nothing to save, so the buttons come back without it", async () => {
      const { rerenderWith } = setup(savable());
      fireEvent.click(screen.getByTestId("layer-save-geojson-sample-points"));
      await screen.findByTestId("layer-save-status-sample-points");

      rerenderWith(savable([]));
      expect(screen.queryByRole("group", { name: /Save/ })).toBeNull();
      rerenderWith(savable());

      expect(
        within(group()).queryByTestId("layer-save-status-sample-points"),
      ).toBeNull();
    });

    it("forgets the outcome when the layer is turned off and on", async () => {
      const { rerenderWith } = setup(savable());
      fireEvent.click(screen.getByTestId("layer-save-geojson-sample-points"));
      await screen.findByTestId("layer-save-status-sample-points");

      rerenderWith({ ...savable(), enabled: false });
      rerenderWith(savable());

      expect(
        screen.queryByTestId("layer-save-status-sample-points"),
      ).toBeNull();
    });

    it("saves nothing for a layer that does not allow it", async () => {
      const { saver } = setup(layerOf(SAMPLE_FEED_LAYER));

      element().save?.("csv");

      await waitFor(() => expect(saver.saved).toHaveLength(0));
    });
  });
});
