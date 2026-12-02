// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeLayerCatalogue,
  FakeMessageCatalogue,
  type IdentifiableLayerDefinition,
  type LayerDefinition,
  SAMPLE_FEED_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LayersPart as LayersSection } from "../panels/SheetContent/sheetPartHarness";
import {
  actAndDraw as act,
  drawElementsWithEvents,
  drawPendingElements,
} from "../reactElementTestHarness";
import { ServicesProvider } from "../services";
import { LiveRegionProvider } from "../ui/LiveRegion";
import { useDataLayers } from "./dataLayersHarness";
import type { DataLayers } from "./useDataLayers";

const NOW = Date.UTC(2026, 10, 9, 12);
const TAP = { latlng: { lat: -33.9, lng: 18.4 }, zoom: 10 };

// The layer item draws its switch and controls a microtask after its own
// nodes; these tests query at once.
drawElementsWithEvents();

const FLOOD: IdentifiableLayerDefinition = {
  ...SAMPLE_IDENTIFY_LAYER,
  disclaimer: "Modelled, not surveyed.",
  identify: {
    ...SAMPLE_IDENTIFY_LAYER.identify,
    fields: {
      ...SAMPLE_IDENTIFY_LAYER.identify.fields,
      more: "properties.more",
    },
    card: {
      ...SAMPLE_IDENTIFY_LAYER.identify.card,
      link: { field: "more", label: "More about this" },
    },
  },
};

function setup(
  definitions: readonly LayerDefinition[],
  messages?: FakeMessageCatalogue,
) {
  const services = createFakeServices({
    layers: new FakeLayerCatalogue(definitions),
    ...(messages ? { messages } : {}),
  });
  const handle: { current: DataLayers | null } = { current: null };
  function Harness() {
    const layers = useDataLayers({ now: () => NOW });
    handle.current = layers;
    return <LayersSection layers={layers} />;
  }
  render(
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <Harness />
      </LiveRegionProvider>
    </ServicesProvider>,
  );
  drawPendingElements();
  const layers = () => handle.current as DataLayers;
  return {
    source: services.fakes.layerSource,
    layers,
    /** Turns the layers on and taps. */
    tap: async (...ids: string[]) => {
      act(() => {
        for (const id of ids) {
          layers().setEnabled(id, true);
        }
      });
      await act(async () => {
        await layers().identifyAt(TAP);
      });
    },
  };
}

describe("a card for an identified feature", () => {
  it("shows the title and lines from the layer's identify card, and the layer's name", async () => {
    const view = setup([FLOOD]);
    view.source.setIdentified(FLOOD.id, [
      samplePoint("a", { title: "Gauge 4", depth: 1.5 }),
    ]);
    await view.tap(FLOOD.id);
    const card = screen.getByTestId("feature-card");
    expect(
      within(card).getByRole("heading", { name: "Gauge 4" }),
    ).toBeInTheDocument();
    expect(within(card).getByText("Sample flood depth")).toBeInTheDocument();
    expect(within(card).getByText("1.5 m deep")).toBeInTheDocument();
    expect(within(card).getByText("Modelled, not surveyed.")).toBeVisible();
  });

  it("leaves out the glyph and the class line, which come from a style it has not got", async () => {
    const view = setup([FLOOD]);
    view.source.setIdentified(FLOOD.id, [samplePoint("a")]);
    await view.tap(FLOOD.id);
    expect(screen.getByTestId("feature-card")).toBeInTheDocument();
    expect(screen.queryByTestId("feature-card-class")).toBeNull();
  });

  it("offers a provider link only when it is https, and no affected area", async () => {
    const view = setup([FLOOD]);
    view.source.setIdentified(FLOOD.id, [
      samplePoint("a", { more: "https://example.test/gauge-4" }),
    ]);
    await view.tap(FLOOD.id);
    expect(screen.getByTestId("feature-card-link")).toHaveAttribute(
      "href",
      "https://example.test/gauge-4",
    );
    expect(screen.queryByTestId("feature-card-detail")).toBeNull();
    expect(screen.getByTestId("feature-card-show")).toBeInTheDocument();
  });

  it("closes with Close card", async () => {
    const view = setup([FLOOD]);
    view.source.setIdentified(FLOOD.id, [samplePoint("a")]);
    await view.tap(FLOOD.id);
    fireEvent.click(screen.getByTestId("feature-card-close"));
    expect(screen.queryByTestId("feature-card")).toBeNull();
  });

  it("still shows a feed feature's glyph and class line", async () => {
    const view = setup([SAMPLE_FEED_LAYER]);
    view.source.setFeatures(SAMPLE_FEED_LAYER.id, [samplePoint("f")]);
    act(() => view.layers().setEnabled(SAMPLE_FEED_LAYER.id, true));
    await act(async () => {});
    act(() => view.layers().select(SAMPLE_FEED_LAYER.id, "f"));
    expect(screen.getByTestId("feature-card-class")).toBeInTheDocument();
  });
});

describe("a list with identified features", () => {
  const OTHER: IdentifiableLayerDefinition = {
    ...SAMPLE_IDENTIFY_LAYER,
    id: "other",
    name: "Other layer",
  };

  it("names each row from its card and its layer, with no glyph, and opens its card with a way back", async () => {
    const view = setup([FLOOD, OTHER]);
    view.source.setIdentified(FLOOD.id, [
      samplePoint("a", { title: "Gauge 4" }),
    ]);
    view.source.setIdentified("other", [
      samplePoint("b", { title: "Gauge 5" }),
    ]);
    await view.tap(FLOOD.id, "other");
    const rows = screen.getAllByTestId("feature-choices-row");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Gauge 4");
    expect(rows[0]).toHaveTextContent("Sample flood depth");
    expect(rows[1]).toHaveTextContent("Gauge 5");
    expect(rows[1]).toHaveTextContent("Other layer");
    for (const row of rows) {
      expect(row.querySelector("svg")).toBeNull();
    }
    fireEvent.click(rows[1] as HTMLElement);
    expect(screen.getByTestId("feature-card-heading")).toHaveTextContent(
      "Gauge 5",
    );
    expect(
      screen.getByTestId("feature-card-heading").querySelector("bdi"),
    ).toHaveTextContent("Gauge 5");
    fireEvent.click(screen.getByTestId("feature-card-back"));
    expect(screen.getAllByTestId("feature-choices-row")).toHaveLength(2);
  });
});

describe("copy", () => {
  const OTHER: IdentifiableLayerDefinition = {
    ...SAMPLE_IDENTIFY_LAYER,
    id: "other",
    name: "Other layer",
  };

  it("asks the catalogue by key for the card and the list, with the count as a plural parameter", async () => {
    const messages = new FakeMessageCatalogue({
      language: "af",
      overrides: {
        "layers.choices.heading": "{count} kenmerk hier|{count} kenmerke hier",
        "layers.card.back": "Terug na lys",
        "layers.card.close": "Maak kaart toe",
      },
    });
    const view = setup([FLOOD, OTHER], messages);
    view.source.setIdentified(FLOOD.id, [samplePoint("a", { title: "G4" })]);
    view.source.setIdentified("other", [samplePoint("b", { title: "G5" })]);
    await view.tap(FLOOD.id, "other");
    expect(screen.getByTestId("feature-choices-heading")).toHaveTextContent(
      "2 kenmerke hier",
    );
    expect(messages.calls).toContainEqual({
      key: "layers.choices.heading",
      params: { count: 2 },
    });
    fireEvent.click(
      screen.getAllByTestId("feature-choices-row")[0] as HTMLElement,
    );
    expect(screen.getByRole("button", { name: "Terug na lys" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Maak kaart toe" })).toBeTruthy();
  });
});
