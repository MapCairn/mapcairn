// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeFileSaver } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { type LayersPartValues, layersPart } from "./layersPart";
import { DEFAULT_FORMATTERS } from "./selectionSession";
import type { DataLayers } from "./useDataLayers";

const LAYERS = {} as DataLayers;

function values(extra: Partial<LayersPartValues> = {}): LayersPartValues {
  return {
    layers: LAYERS,
    map: null,
    saver: new FakeFileSaver(),
    reducedMotion: false,
    geometry: {
      layout: "sheet",
      viewport: { width: 400, height: 800 },
      panelEdge: null,
    },
    mapKeyClearance: null,
    ...extra,
  };
}

describe("the Layers part", () => {
  it("is nothing without layers", () => {
    expect(layersPart(values({ layers: undefined }))).toBeUndefined();
  });

  it("offers Turn off all layers and the built-in formatters unless told otherwise", () => {
    const part = layersPart(values());
    expect(part?.showTurnOffAll).toBe(true);
    expect(part?.formatters).toBe(DEFAULT_FORMATTERS);
    expect(layersPart(values({ showTurnOffAll: false }))?.showTurnOffAll).toBe(
      false,
    );
  });

  it("counts the device as online unless it says it is not", () => {
    expect(layersPart(values({ online: undefined }))?.online).toBe(true);
    expect(layersPart(values({ online: true }))?.online).toBe(true);
    expect(layersPart(values({ online: false }))?.online).toBe(false);
  });

  it("carries the map key's reach with the chrome's geometry", () => {
    expect(layersPart(values({ mapKeyClearance: 120 }))?.geometry).toEqual({
      layout: "sheet",
      viewport: { width: 400, height: 800 },
      panelEdge: null,
      mapKeyClearance: 120,
    });
  });
});
