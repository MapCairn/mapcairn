// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeLayerCatalogue,
  type FakeServices,
  type LayerDefinition,
  SAMPLE_QUERY_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { act, render, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it } from "vitest";
import { ServicesProvider } from "../services";
import { LiveRegionProvider } from "../ui/LiveRegion";
import { useDataLayers } from "./dataLayersHarness";
import type { DataLayers } from "./useDataLayers";

const NOW = Date.UTC(2026, 10, 9, 12);
const AREA = { west: 2.2, south: 48.8, east: 2.5, north: 48.95 };
/** A view twice as wide as {@link AREA}, so it asks for a window of its own that still holds AREA. */
const WIDER_AREA = { west: 2.0, south: 48.65, east: 2.6, north: 49.1 };

/** Mounts the hook under StrictMode, which renders every component twice and mounts, unmounts and mounts its effects again. */
function mountStrict(definitions: readonly LayerDefinition[]) {
  const services: FakeServices = createFakeServices({
    layers: new FakeLayerCatalogue(definitions),
  });
  const committed: { current: DataLayers | null } = { current: null };

  function Harness() {
    committed.current = useDataLayers({ now: () => NOW });
    return null;
  }

  render(
    <StrictMode>
      <ServicesProvider services={services}>
        <LiveRegionProvider>
          <Harness />
        </LiveRegionProvider>
      </ServicesProvider>
    </StrictMode>,
  );
  const hook = () => {
    if (!committed.current) {
      throw new Error("Not mounted");
    }
    return committed.current;
  };
  return { hook, source: services.fakes.layerSource };
}

describe("useDataLayers under StrictMode", () => {
  it("asks for the same window as before, which renders twice", async () => {
    const { hook, source } = mountStrict([SAMPLE_QUERY_LAYER]);
    source.setFeatures("sample-query", [samplePoint("a")]);
    act(() => hook().setEnabled("sample-query", true));
    act(() => hook().setView(AREA, 12));
    await waitFor(() => expect(source.requests).toHaveLength(1));
    act(() => hook().setView(WIDER_AREA, 12));
    await waitFor(() => expect(source.requests).toHaveLength(2));
    await act(async () => {});
    expect(source.requests).toHaveLength(2);
  });
});
