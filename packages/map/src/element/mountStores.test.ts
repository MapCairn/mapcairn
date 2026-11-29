// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  MemorySettingsStore,
  SAMPLE_TILE_LAYER,
  type Services,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import { MountMapError } from "./MountMapError";
import type { MapCairnOptions, MapHandle } from "./types";

afterEach(destroyMounted);

const TILE = SAMPLE_TILE_LAYER.id;
const SECOND_TILE_LAYER = { ...SAMPLE_TILE_LAYER, id: "second-tiles" };
const LAYER_OPTIONS: MapCairnOptions = {
  tools: ["map-options", "measure"],
  layers: [SAMPLE_TILE_LAYER, SECOND_TILE_LAYER],
};

async function mountedWithLayers(options: MapCairnOptions = LAYER_OPTIONS) {
  const element = container();
  const handle = mountOn(element, harness(), options);
  await drawn(handle);
  return { element, handle };
}

/** Waits until the map's interface has told the store about the layers. */
function listed(handle: MapHandle) {
  return vi.waitFor(() =>
    expect(handle.layerState.getState().catalogue).toBe("ready"),
  );
}

describe("the layers store of a mounted map", () => {
  it("lists each layer with whether it is on and its status", async () => {
    const { handle } = await mountedWithLayers();
    await listed(handle);
    expect(handle.layerState.getState()).toEqual({
      catalogue: "ready",
      layers: [
        { id: TILE, enabled: false, status: "off" },
        { id: SECOND_TILE_LAYER.id, enabled: false, status: "off" },
      ],
    });
  });

  it("is still loading, with no layers, until the interface has drawn", async () => {
    const element = container();
    const handle = mountOn(element, harness(), LAYER_OPTIONS);
    expect(handle.layerState.getState()).toEqual({
      catalogue: "loading",
      layers: [],
    });
    await drawn(handle);
  });

  it("turns a layer on and off through setLayerEnabled, and says so once each time", async () => {
    const { handle } = await mountedWithLayers();
    await listed(handle);
    const listener = vi.fn();
    handle.layerState.subscribe(listener);

    handle.setLayerEnabled(TILE, true);
    await vi.waitFor(() =>
      expect(handle.layerState.getState().layers[0]).toEqual({
        id: TILE,
        enabled: true,
        status: "on",
      }),
    );
    expect(listener).toHaveBeenCalledTimes(1);

    handle.setLayerEnabled(TILE, false);
    await vi.waitFor(() =>
      expect(handle.layerState.getState().layers[0]?.enabled).toBe(false),
    );
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("returns the same object until something changes, and never calls a listener from subscribe", async () => {
    const { handle } = await mountedWithLayers();
    await listed(handle);
    const first = handle.layerState.getState();
    const listener = vi.fn();
    const stop = handle.layerState.subscribe(listener);
    expect(listener).not.toHaveBeenCalled();
    handle.setLayerEnabled("no-such-layer", true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(handle.layerState.getState()).toBe(first);
    expect(listener).not.toHaveBeenCalled();

    stop();
    handle.setLayerEnabled(TILE, true);
    await vi.waitFor(() =>
      expect(handle.layerState.getState().layers[0]?.enabled).toBe(true),
    );
    expect(listener).not.toHaveBeenCalled();
  });

  it("works when its methods are passed on, as useSyncExternalStore reads them", async () => {
    const { handle } = await mountedWithLayers();
    const { getState, subscribe } = handle.layerState;
    await vi.waitFor(() => expect(getState().catalogue).toBe("ready"));
    expect(typeof subscribe(() => {})).toBe("function");
  });

  it("goes back to loading, with no layers, when the map is destroyed, and its actions do nothing", async () => {
    const { handle } = await mountedWithLayers();
    await listed(handle);
    const listener = vi.fn();
    handle.layerState.subscribe(listener);
    handle.destroy();
    expect(handle.layerState.getState()).toEqual({
      catalogue: "loading",
      layers: [],
    });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(() => handle.setLayerEnabled(TILE, true)).not.toThrow();
    expect(() => handle.chooseBasemap("dark")).not.toThrow();
  });

  it("has no layers when the page gave none", async () => {
    const { handle } = await mountedWithLayers({ tools: ["map-options"] });
    await listed(handle);
    expect(handle.layerState.getState().layers).toEqual([]);
  });
});

describe("chooseBasemap", () => {
  it("does what picking the basemap does: the map draws it and the choice is saved", async () => {
    const settings = new MemorySettingsStore();
    const tools = harness();
    const element = container();
    const handle = mountOn(
      element,
      {
        ...tools,
        dependencies: {
          ...tools.dependencies,
          decorateServices: (services: Services) => ({
            ...services,
            settings,
          }),
        },
      },
      {},
    );
    await drawn(handle);

    handle.chooseBasemap("dark");

    await vi.waitFor(() =>
      expect(tools.adapters[0]?.setBasemap).toHaveBeenCalledWith(
        expect.objectContaining({ id: "dark" }),
      ),
    );
    await vi.waitFor(() => expect(settings.get().basemapId).toBe("dark"));
  });

  it("refuses a basemap that is not offered, naming the ones that are", async () => {
    const { handle } = await mountedWithLayers();
    expect(() => handle.chooseBasemap("nowhere")).toThrow(MountMapError);
    expect(() => handle.chooseBasemap("nowhere")).toThrow(/Use one of/);
  });
});

describe("showMeasurement", () => {
  const LINE = [
    { lat: 0, lng: 0 },
    { lat: 0, lng: 1 },
  ];

  async function measureToolbar(element: HTMLElement) {
    return vi.waitFor(() => {
      const found = element.querySelector('[data-testid="measure-readout"]');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
  }

  it("opens the measure tool with the points, so the person sees the total", async () => {
    const { element, handle } = await mountedWithLayers();
    handle.showMeasurement("distance", LINE);
    const readout = await measureToolbar(element);
    await vi.waitFor(() => expect(readout.textContent).toMatch(/111/));
  });

  it("replaces the points of a measurement that is open, and can switch to an area", async () => {
    const { element, handle } = await mountedWithLayers();
    handle.showMeasurement("distance", LINE);
    await measureToolbar(element);
    handle.showMeasurement("area", [
      { lat: 0, lng: 0 },
      { lat: 0, lng: 1 },
      { lat: 1, lng: 0 },
    ]);
    await vi.waitFor(() =>
      expect(
        element.querySelector('[data-testid="measure-readout"]')?.textContent,
      ).toMatch(/km²|m²/),
    );
  });

  it("does nothing when the map has no measure tool", async () => {
    const { element, handle } = await mountedWithLayers({ tools: ["search"] });
    handle.showMeasurement("distance", LINE);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(element.querySelector('[data-testid="measure-toolbar"]')).toBeNull();
  });

  it.each([
    ["a mode that is not known", "walk", LINE],
    ["points that are not a list", "distance", "here"],
    ["a point outside the world", "distance", [{ lat: 95, lng: 0 }]],
    ["a point with no longitude", "distance", [{ lat: 1 }]],
  ])("refuses %s", async (_name, mode, points) => {
    const { handle } = await mountedWithLayers();
    expect(() =>
      handle.showMeasurement(mode as never, points as never),
    ).toThrow(MountMapError);
  });
});
