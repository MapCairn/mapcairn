// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeLayerCatalogue,
  FakeLayerSource,
  type LayerGeometry,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { defineMapCairnElement } from "./defineMapCairnElement";
import { destroyMounted, harness } from "./elementTestHarness";
import type { MapCairnMapElement } from "./elementTypes";
import { OVERLAY_ID_PREFIX } from "./hostOverlays";

afterEach(destroyMounted);

let counter = 0;

/** An element of `map`'s own definition on fake services, with the layers tool. */
function drawnElement() {
  counter += 1;
  const name = `test-refresh-overlay-${counter}`;
  defineMapCairnElement(name);
  const element = document.createElement(name) as MapCairnMapElement;
  element.getBoundingClientRect = () =>
    ({ height: 300, width: 400 }) as DOMRect;
  element.setAttribute("tools", "layers");
  const tool = harness();
  element.services = createFakeServices({
    createMapAdapter: tool.dependencies.createMapAdapter,
    layers: new FakeLayerCatalogue([SAMPLE_TILE_LAYER]),
    layerSource: new FakeLayerSource(),
  });
  return { element, adapters: tool.adapters };
}

const LINE: LayerGeometry = {
  type: "LineString",
  coordinates: [
    [18.4, -33.9],
    [18.5, -33.8],
  ],
};

/** The most the first load of the interface, compiled as it is asked for, may take on a busy machine. */
const FIRST_LOAD_TIMEOUT_MS = 30_000;

beforeAll(async () => {
  const { element } = drawnElement();
  document.body.append(element);
  await vi.waitFor(() => expect(element.map).toBeDefined(), {
    timeout: FIRST_LOAD_TIMEOUT_MS,
  });
  destroyMounted();
  element.remove();
}, FIRST_LOAD_TIMEOUT_MS);

describe("refreshLayer, setOverlay and clearOverlay on the element", () => {
  it("have the methods before the element has a map, and calling them then sends no error", () => {
    const { element } = drawnElement();
    const errors = vi.fn();
    element.addEventListener("mapcairn-error", errors);
    expect(element.refreshLayer).toBeTypeOf("function");
    expect(element.setOverlay).toBeTypeOf("function");
    expect(element.clearOverlay).toBeTypeOf("function");
    element.refreshLayer?.(SAMPLE_TILE_LAYER.id);
    element.setOverlay?.("a", { geometries: [LINE] });
    element.clearOverlay?.("a");
    expect(errors).not.toHaveBeenCalled();
  });

  it("draw and clear an overlay through the map it draws, and refresh a layer that is on", async () => {
    const { element, adapters } = drawnElement();
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());
    await vi.waitFor(() => expect(adapters).toHaveLength(1));
    const adapter = adapters[0];
    await vi.waitFor(() =>
      expect(element.layersState.getState().catalogue).toBe("ready"),
    );

    element.setOverlay?.("a", { geometries: [LINE] });
    expect(adapter?.drawnLayers()).toEqual([
      { id: `${OVERLAY_ID_PREFIX}a`, kind: "shapes", count: 1 },
    ]);
    element.clearOverlay?.("a");
    expect(adapter?.drawnLayers()).toEqual([]);

    element.setLayerEnabled(SAMPLE_TILE_LAYER.id, true);
    await vi.waitFor(() => expect(adapter?.drawnLayers()).toHaveLength(1));
    element.refreshLayer?.(SAMPLE_TILE_LAYER.id);
    await vi.waitFor(() =>
      expect(adapter?.refreshedLayers()).toEqual([SAMPLE_TILE_LAYER.id]),
    );
  });

  it("send mapcairn-error, and do not throw, for an id or shape that is not usable", async () => {
    const { element } = drawnElement();
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());
    const errors = vi.fn();
    element.addEventListener("mapcairn-error", errors);
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => element.refreshLayer?.(3 as never)).not.toThrow();
    expect(() =>
      element.setOverlay?.("a", { geometries: "x" } as never),
    ).not.toThrow();
    expect(() => element.clearOverlay?.("" as never)).not.toThrow();

    expect(errors).toHaveBeenCalledTimes(3);
  });
});
