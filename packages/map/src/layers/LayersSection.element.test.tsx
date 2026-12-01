// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createFormatterRegistry,
  FakeLayerCatalogue,
  FakeMapAdapter,
  SAMPLE_LAYERS,
} from "@mapcairn/core";
import { render, screen } from "@testing-library/react";
import { createRef, type ReactNode, useEffect, useRef } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChromeLayoutProvider } from "../chrome/layoutContext";
import {
  testChromeLayout,
  testMapContext,
} from "../chrome/MapChrome/chromeTestHarness";
import { MapContext } from "../host";
import { privateElements } from "../lit/privateElements";
import { elementHost } from "../panels/Section/Section.css";
import { drawPendingElements } from "../reactElementTestHarness";
import { ServicesProvider } from "../services";
import { LiveRegionProvider } from "../ui/LiveRegion";
import { LayersSection, type LayersSectionProps } from "./LayersSection";
import type { LayersSectionElement } from "./LayersSectionElement";
import { type DataLayers, useDataLayers } from "./useDataLayers";

const announce = vi.hoisted(() => vi.fn());
vi.mock("../ui/LiveRegion", async (original) => ({
  ...(await original<typeof import("../ui/LiveRegion")>()),
  useAnnounce: () => announce,
}));

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("dir");
});

function element(): LayersSectionElement {
  return screen.getByTestId("sheet-section-layers")
    .parentElement as LayersSectionElement;
}

function setup(
  props: Partial<LayersSectionProps> = {},
  {
    catalogue = new FakeLayerCatalogue(SAMPLE_LAYERS),
    around = (node: ReactNode): ReactNode => node,
  } = {},
) {
  const services = createFakeServices({ layers: catalogue });
  const handle: { current: DataLayers | null } = { current: null };
  function Harness(more: Partial<LayersSectionProps>) {
    const layers = useDataLayers();
    handle.current = layers;
    return <LayersSection layers={layers} {...more} />;
  }
  const tree = (more: Partial<LayersSectionProps>) => (
    <ServicesProvider services={services}>
      <LiveRegionProvider>{around(<Harness {...more} />)}</LiveRegionProvider>
    </ServicesProvider>
  );
  const view = render(tree(props));
  drawPendingElements();
  return {
    ...view,
    services,
    catalogue,
    layers: () => handle.current as DataLayers,
    rerenderWith: (more: Partial<LayersSectionProps>) => {
      view.rerender(tree(more));
      drawPendingElements();
    },
  };
}

describe("the Layers section, drawn by its private element", () => {
  it("draws one element and nothing else of its own, with the host that adds no box", () => {
    const { container } = setup();
    const regions = container.querySelectorAll(
      "[data-testid^='live-region']",
    ).length;

    expect(element().localName).toMatch(/^mapcairn-layers-section-\d+$/);
    expect(element().className).toBe(elementHost);
    expect(container.children).toHaveLength(regions + 1);
  });

  it("draws nothing before the elements have loaded", () => {
    vi.spyOn(privateElements, "state").mockReturnValue({ status: "loading" });
    setup();

    expect(screen.queryByRole("region", { name: "Layers" })).toBeNull();
  });

  it("is absent from server markup", () => {
    const html = renderToString(
      <ServicesProvider services={createFakeServices()}>
        <LayersSection
          layers={
            {
              layers: [],
              catalogue: { status: "loading" },
            } as unknown as DataLayers
          }
        />
      </ServicesProvider>,
    );

    expect(html).not.toContain("mapcairn-");
    expect(html).not.toContain("<section");
  });

  it("hands the element what it reads from the services, the map and the page", () => {
    const adapter = new FakeMapAdapter();
    const onShowOnMap = vi.fn();
    const formatters = createFormatterRegistry();
    document.documentElement.dir = "rtl";
    const view = setup(
      { onShowOnMap, formatters, intro: "Ours.", showTurnOffAll: false },
      {
        around: (node) => (
          <MapContext.Provider value={testMapContext({ adapter })}>
            <ChromeLayoutProvider
              value={testChromeLayout({
                layout: "panel",
                viewport: { width: 800, height: 600 },
                panelEdge: 300,
                mapKeyClearance: 120,
              })}
            >
              {node}
            </ChromeLayoutProvider>
          </MapContext.Provider>
        ),
      },
    );
    const section = element();

    expect(section.layers).toBe(view.layers());
    expect(section.messages).toBe(view.services.messages);
    expect(section.formatters).toBe(formatters);
    expect(section.geometry).toEqual({
      layout: "panel",
      viewport: { width: 800, height: 600 },
      panelEdge: 300,
      direction: "rtl",
      mapKeyClearance: 120,
    });
    expect(section.map).toBe(adapter);
    expect(section.announce).toBe(announce);
    expect(section.saver).toBe(view.services.fileSaver);
    expect(section.onShowOnMap).toBe(onShowOnMap);
    expect(section.intro).toBe("Ours.");
    expect(section.showTurnOffAll).toBe(false);
    expect(section.online).toBe(true);
    expect(section.reducedMotion).toBe(false);
    expect(section.headingLevel).toBe(3);
    expect(section.headingId).not.toBe("");
  });

  it("follows the device's preferences as they change, and has no map where none is around it", () => {
    const view = setup();

    view.services.fakes.preferences.set({
      online: false,
      reducedMotion: true,
    });
    view.rerenderWith({});

    expect(element().online).toBe(false);
    expect(element().reducedMotion).toBe(true);
    expect(element().map).toBeNull();
    expect(element().showTurnOffAll).toBe(true);
    expect(element().intro).toBeUndefined();
  });

  it("hands the heading to the ref, at the level asked, and again when a hidden section appears", () => {
    const headingRef = createRef<HTMLHeadingElement>();
    const catalogue = new FakeLayerCatalogue();
    const view = setup({ headingRef, headingLevel: 4 }, { catalogue });
    expect(headingRef.current).toBeNull();
    expect(screen.queryByRole("region", { name: "Layers" })).toBeNull();

    catalogue.setState({ status: "loading" });
    view.rerenderWith({ headingRef, headingLevel: 4 });

    expect(headingRef.current).toBe(
      screen.getByRole("heading", { name: "Layers", level: 4 }),
    );
  });

  it("gives two sections ids of their own", () => {
    function Two() {
      const layers = useDataLayers();
      return (
        <>
          <LayersSection layers={layers} />
          <LayersSection layers={layers} />
        </>
      );
    }
    render(
      <ServicesProvider
        services={createFakeServices({
          layers: new FakeLayerCatalogue(SAMPLE_LAYERS),
        })}
      >
        <LiveRegionProvider>
          <Two />
        </LiveRegionProvider>
      </ServicesProvider>,
    );
    drawPendingElements();

    const [first, second] = screen.getAllByRole("heading", { name: "Layers" });
    expect(first?.id).not.toBe(second?.id);
  });

  it("depends on a clock that the layers hook keeps the same function between renders, so the section's memos hold in the app", () => {
    const view = setup();
    const first = view.layers().now;

    view.rerenderWith({});

    expect(view.layers().now).toBe(first);
  });

  it("answers a tap after the parent's own effect, so the card takes focus from the heading the sheet focused", async () => {
    /** As the sheet: focuses the section it opens on, in an effect of its own. */
    function Sheet({ layers }: { readonly layers: DataLayers }) {
      const heading = useRef<HTMLHeadingElement>(null);
      useEffect(() => {
        heading.current?.focus();
      }, []);
      return <LayersSection layers={layers} headingRef={heading} />;
    }
    const services = createFakeServices({
      layers: new FakeLayerCatalogue(SAMPLE_LAYERS),
    });
    services.fakes.layerSource.setFeatures("sample-points", []);
    const choice = {
      layer: { definition: SAMPLE_LAYERS[0] },
      feature: {
        id: "a",
        fields: {},
        geometry: { type: "Point", coordinates: [0, 0] },
      },
    };
    const consumeFocus = vi.fn();
    function Parent() {
      const layers = useDataLayers();
      return (
        <Sheet
          layers={{
            ...layers,
            choices: [choice] as never,
            focusPending: consumeFocus.mock.calls.length === 0,
            consumeFocus,
          }}
        />
      );
    }
    render(
      <ServicesProvider services={services}>
        <LiveRegionProvider>
          <Parent />
        </LiveRegionProvider>
      </ServicesProvider>,
    );

    await vi.waitFor(() =>
      expect(screen.getByTestId("feature-choices-heading")).toHaveFocus(),
    );
    expect(consumeFocus).toHaveBeenCalledOnce();
  });
});
