// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import type { LayerStatus } from "../layers/layerStatus";
import {
  createValueStore,
  type MapLayerStatus,
  type MapLayersState,
  NO_LAYERS,
  sameLayers,
} from "./stores";

const ONE: MapLayersState = {
  catalogue: "ready",
  layers: [{ id: "a", enabled: true, status: "on" }],
};

describe("MapLayerStatus", () => {
  it("names the same statuses as the layers' own", () => {
    expectTypeOf<MapLayerStatus>().toEqualTypeOf<LayerStatus["kind"]>();
  });
});

describe("sameLayers", () => {
  it("is true for equal content in other objects", () => {
    expect(
      sameLayers(ONE, {
        catalogue: "ready",
        layers: [{ id: "a", enabled: true, status: "on" }],
      }),
    ).toBe(true);
  });

  it.each([
    ["the catalogue", { ...ONE, catalogue: "failed" as const }],
    ["a count", NO_LAYERS],
    [
      "an id",
      { ...ONE, layers: [{ id: "b", enabled: true, status: "on" as const }] },
    ],
    [
      "enabled",
      { ...ONE, layers: [{ id: "a", enabled: false, status: "on" as const }] },
    ],
    [
      "a status",
      { ...ONE, layers: [{ id: "a", enabled: true, status: "off" as const }] },
    ],
  ])("is false when %s differs", (_name, other) => {
    expect(sameLayers(ONE, other)).toBe(false);
  });
});

describe("createValueStore", () => {
  it("keeps the state while it is the same, and tells the listeners once of a change", () => {
    const store = createValueStore(NO_LAYERS, sameLayers);
    const listener = vi.fn();
    store.subscribe(listener);
    store.set(NO_LAYERS);
    expect(listener).not.toHaveBeenCalled();
    store.set(ONE);
    expect(store.getState()).toBe(ONE);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("lets a listener unsubscribe itself while it is called", () => {
    const store = createValueStore(NO_LAYERS, sameLayers);
    const second = vi.fn();
    const stop = store.subscribe(() => stop());
    store.subscribe(second);
    store.set(ONE);
    store.set(NO_LAYERS);
    expect(second).toHaveBeenCalledTimes(2);
  });
});
