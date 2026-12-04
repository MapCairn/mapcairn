// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FAKE_RASTER_BASEMAP,
  type FakeMapAdapter,
} from "@mapcairn/core";
import { act, render } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { createMapRegion, type MapRegionInputs } from "../host/mapRegion";
import { privateElements } from "../lit/privateElements";
import { ServicesProvider } from "../services";
import { LiveRegionProvider } from "../ui/LiveRegion";
import { MapRegionContent } from "./MapRegionContent";
import type { RegionContentInputs } from "./regionContent";

const VIEW = { center: { lat: 0, lng: 0 }, zoom: 3, bearing: 0 };

afterEach(() => {
  document.body.replaceChildren();
});

const content: Omit<RegionContentInputs, "messages" | "announce"> = {
  bindings: {
    layers: null,
    draw: {
      handles: [],
      onHandleDrag: () => undefined,
      onHandleHover: () => undefined,
    },
  },
  geometry: {
    layout: "sheet",
    viewport: { width: 390, height: 800 },
    panelEdge: null,
  },
  direction: "ltr",
  result: null,
  selected: null,
  drawn: null,
  accuracy: null,
  measure: null,
  stops: { stops: [], showCrosshair: false },
  pin: { lat: 1, lng: 2 },
  highlights: null,
};

async function setup() {
  await privateElements.define();
  const defined = privateElements.state();
  if (defined.status !== "ready") {
    throw new Error("The private elements did not load.");
  }
  const services = createFakeServices();
  const engines: FakeMapAdapter[] = [];
  const inputs: MapRegionInputs = {
    engine: {
      createAdapter: () => {
        const adapter = services.createMapAdapter();
        engines.push(adapter as FakeMapAdapter);
        return adapter;
      },
      basemap: FAKE_RASTER_BASEMAP,
      reducedMotion: false,
      projection: "flat",
    },
    messages: services.messages,
    cursor: "grab",
    keyHelp: [],
    shortcuts: {},
  };
  const region = createMapRegion({ initialView: VIEW, helpId: "help" }, inputs);
  const box = document.body.appendChild(document.createElement("div"));
  region.mount(box);
  region.start();
  await act(async () => {
    await Promise.resolve();
  });
  const view = render(
    <StrictMode>
      <ServicesProvider services={services}>
        <LiveRegionProvider>
          <MapRegionContent region={region} inputs={content} />
        </LiveRegionProvider>
      </ServicesProvider>
    </StrictMode>,
  );
  await act(async () => {
    await Promise.resolve();
  });
  return { region, box, view, overlays: defined.value.overlays };
}

describe("MapRegionContent under StrictMode", () => {
  it("draws the overlays once, after React mounts, cleans up and mounts again", async () => {
    const { box, overlays } = await setup();

    await act(async () => {
      await Promise.resolve();
    });

    expect(box.querySelectorAll(overlays)).toHaveLength(1);
  });

  it("takes what it drew out when it is removed, and again when the region is taken down", async () => {
    const { region, box, view, overlays } = await setup();

    view.unmount();
    expect(box.querySelectorAll(overlays)).toHaveLength(0);

    region.unmount();
    expect(box.children).toHaveLength(0);
  });
});
