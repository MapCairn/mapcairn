// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createDecoderRegistry,
  createFakeServices,
  createFormatterRegistry,
  createStaticLayerCatalogue,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineMapCairnElement } from "./defineMapCairnElement";
import { destroyMounted, harness } from "./elementTestHarness";
import type { MapCairnMapElement } from "./elementTypes";

afterEach(destroyMounted);

const TILE = SAMPLE_TILE_LAYER.id;
let counter = 0;

/** An element of `map`'s own definition on fake services that offer one layer. */
function layerElement(): MapCairnMapElement {
  counter += 1;
  const name = `test-stores-map-${counter}`;
  defineMapCairnElement(name);
  const element = document.createElement(name) as MapCairnMapElement;
  element.getBoundingClientRect = () =>
    ({ height: 300, width: 400 }) as DOMRect;
  element.setAttribute("tools", "map-options");
  element.services = createFakeServices({
    layers: createStaticLayerCatalogue([SAMPLE_TILE_LAYER], {
      decoders: createDecoderRegistry(),
      formatters: createFormatterRegistry(),
    }),
    createMapAdapter: harness().dependencies.createMapAdapter,
  });
  return element;
}

describe("the layer store of the element", () => {
  it("is empty and loading before the element has a map", () => {
    const element = layerElement();
    expect(element.layerState.getState()).toEqual({
      catalogue: "loading",
      layers: [],
    });
  });

  it("follows the map it draws, and setLayerEnabled turns a layer on", async () => {
    const element = layerElement();
    document.body.append(element);
    await vi.waitFor(() =>
      expect(element.layerState.getState().layers).toEqual([
        { id: TILE, enabled: false, status: "off" },
      ]),
    );
    const listener = vi.fn();
    element.layerState.subscribe(listener);

    element.setLayerEnabled(TILE, true);

    await vi.waitFor(() =>
      expect(element.layerState.getState().layers[0]?.enabled).toBe(true),
    );
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("keeps one object and one subscription across a redraw, and tells the subscriber of the change", async () => {
    const element = layerElement();
    document.body.append(element);
    await vi.waitFor(() =>
      expect(element.layerState.getState().catalogue).toBe("ready"),
    );
    const store = element.layerState;
    const { getState } = store;
    const listener = vi.fn();
    store.subscribe(listener);
    element.setLayerEnabled(TILE, true);
    await vi.waitFor(() => expect(getState().layers[0]?.enabled).toBe(true));
    listener.mockClear();
    const first = element.map;

    element.setAttribute("label", "A new name");
    await vi.waitFor(() => expect(element.map).not.toBe(first));

    expect(element.layerState).toBe(store);
    expect(listener).toHaveBeenCalled();
    await vi.waitFor(() => expect(getState().catalogue).toBe("ready"));
    // The new map reads the layers that are on from the shared link again.
    expect(getState().layers[0]?.enabled).toBe(true);
  });

  it("goes back to loading and tells the subscriber when the element leaves the page", async () => {
    const element = layerElement();
    document.body.append(element);
    await vi.waitFor(() =>
      expect(element.layerState.getState().catalogue).toBe("ready"),
    );
    const listener = vi.fn();
    element.layerState.subscribe(listener);

    element.remove();

    await vi.waitFor(() =>
      expect(element.layerState.getState()).toEqual({
        catalogue: "loading",
        layers: [],
      }),
    );
    expect(listener).toHaveBeenCalledTimes(1);
    expect(() => element.setLayerEnabled(TILE, true)).not.toThrow();
  });

  it("does nothing for chooseBasemap and showMeasurement while it has no map", () => {
    const element = layerElement();
    expect(() => element.chooseBasemap("dark")).not.toThrow();
    expect(() =>
      element.showMeasurement("distance", [{ lat: 0, lng: 0 }]),
    ).not.toThrow();
  });
});
