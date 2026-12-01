// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMessageCatalogue,
  type LayerDefinition,
  SAMPLE_FEED_LAYER,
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
import { ServicesProvider } from "../services";
import { LiveRegionProvider } from "../ui/LiveRegion";
import { SaveFeatures } from "./SaveFeatures";
import type { DataLayerState } from "./useDataLayers";

const ALLOWED: LayerDefinition = { ...SAMPLE_FEED_LAYER, saveFeatures: true };
const FEATURES = [samplePoint("a"), samplePoint("b")];

function layerOf(
  definition: LayerDefinition,
  features = FEATURES,
): DataLayerState {
  return {
    definition,
    enabled: true,
    controls: {},
    status: { kind: "ready" } as DataLayerState["status"],
    features,
    sortId: "",
    sorted: features,
  };
}

function setup(layer: DataLayerState, messages = new FakeMessageCatalogue()) {
  const services = createFakeServices({ messages });
  const tree = (current: DataLayerState, savedOn = "2026-11-25") => (
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <SaveFeatures layer={current} savedOn={savedOn} />
      </LiveRegionProvider>
    </ServicesProvider>
  );
  const view = render(tree(layer));
  return {
    saver: services.fakes.fileSaver,
    rerenderWith: (current: DataLayerState, savedOn?: string) =>
      view.rerender(tree(current, savedOn)),
  };
}

const group = () =>
  screen.getByRole("group", { name: "Save the features of Sample points" });
const polite = () => screen.getByTestId("live-region-polite");
const assertive = () => screen.getByTestId("live-region-assertive");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("SaveFeatures", () => {
  it("draws the buttons through the private element, named for the layer", () => {
    setup(layerOf(ALLOWED));

    expect(group().parentElement?.localName).toMatch(
      /^mapcairn-save-features-/,
    );
    expect(
      screen.getByTestId("layer-save-geojson-sample-points"),
    ).toBeInTheDocument();
  });

  it("looks its words up in the active catalogue", () => {
    setup(
      layerOf(ALLOWED),
      new FakeMessageCatalogue({
        overrides: {
          "layers.save.group": "Stoor {name}",
          "layers.save.geojson": "As GeoJSON",
        },
      }),
    );

    expect(
      screen.getByRole("group", { name: "Stoor Sample points" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "As GeoJSON" })).toBeVisible();
  });

  it.each([
    ["a layer that does not allow it", layerOf(SAMPLE_FEED_LAYER)],
    ["a layer with no features", layerOf(ALLOWED, [])],
  ])("draws nothing for %s", (_name, layer) => {
    setup(layer);

    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("draws nothing until the private elements have arrived, then draws", () => {
    const state = vi
      .spyOn(privateElements, "state")
      .mockReturnValue({ status: "loading" });
    const { rerenderWith } = setup(layerOf(ALLOWED));

    expect(screen.queryByRole("group")).toBeNull();

    state.mockRestore();
    rerenderWith(layerOf(ALLOWED));

    expect(group()).toBeInTheDocument();
  });

  it("saves the file of the button pressed and hands it to the saver", async () => {
    const { saver } = setup(layerOf(ALLOWED));

    fireEvent.click(screen.getByTestId("layer-save-csv-sample-points"));

    await waitFor(() => expect(saver.saved).toHaveLength(1));
    expect(saver.saved[0]?.filename).toBe("sample-points-2026-11-25.csv");
    expect(saver.saved[0]?.mimeType).toBe("text/csv;charset=utf-8");
  });

  it("saves again for each press: there is no busy state to wait out", async () => {
    const { saver } = setup(layerOf(ALLOWED));

    fireEvent.click(screen.getByTestId("layer-save-geojson-sample-points"));
    fireEvent.click(screen.getByTestId("layer-save-geojson-sample-points"));

    await waitFor(() => expect(saver.saved).toHaveLength(2));
  });

  it("writes the outcome beside the buttons and announces it politely", async () => {
    setup(layerOf(ALLOWED));

    fireEvent.click(screen.getByTestId("layer-save-geojson-sample-points"));

    const status = await screen.findByTestId("layer-save-status-sample-points");
    expect(status).toHaveTextContent("sample-points-2026-11-25.geojson");
    await waitFor(() =>
      expect(polite()).toHaveTextContent("sample-points-2026-11-25.geojson"),
    );
    expect(assertive()).toBeEmptyDOMElement();
  });

  it("writes a failure beside the buttons and announces it assertively", async () => {
    const { saver } = setup(layerOf(ALLOWED));
    saver.failWith("failed");

    fireEvent.click(screen.getByTestId("layer-save-geojson-sample-points"));

    const status = await screen.findByTestId("layer-save-status-sample-points");
    expect(status).toHaveTextContent("could not be saved");
    await waitFor(() =>
      expect(assertive()).toHaveTextContent("could not be saved"),
    );
  });

  it("keeps the outcome while there is nothing to save, and shows it again with the buttons", async () => {
    const { rerenderWith } = setup(layerOf(ALLOWED));
    fireEvent.click(screen.getByTestId("layer-save-geojson-sample-points"));
    await screen.findByTestId("layer-save-status-sample-points");

    rerenderWith(layerOf(ALLOWED, []));
    expect(screen.queryByRole("group")).toBeNull();
    rerenderWith(layerOf(ALLOWED));

    expect(
      within(group()).getByTestId("layer-save-status-sample-points"),
    ).toBeInTheDocument();
  });

  it("does not draw the element again when it re-renders with equal inputs", () => {
    const loaded = privateElements.state();
    const tag = loaded.status === "ready" ? loaded.value.saveFeatures : "";
    const prototype = customElements.get(tag)?.prototype as {
      render: () => unknown;
    };
    const drawing = vi.spyOn(prototype, "render");
    const layer = layerOf(ALLOWED);
    const { rerenderWith } = setup(layer);
    const drawn = drawing.mock.calls.length;

    rerenderWith(layer);
    rerenderWith({ ...layer });

    expect(drawing.mock.calls.length).toBe(drawn);
  });
});
