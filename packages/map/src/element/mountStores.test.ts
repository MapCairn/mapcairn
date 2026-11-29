// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { SAMPLE_TILE_LAYER } from "@mapcairn/core";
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
  tools: ["map-options"],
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
    expect(handle.layersState.getState().catalogue).toBe("ready"),
  );
}

describe("the layers store of a mounted map", () => {
  it("lists each layer with whether it is on and its status", async () => {
    const { handle } = await mountedWithLayers();
    await listed(handle);
    expect(handle.layersState.getState()).toEqual({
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
    expect(handle.layersState.getState()).toEqual({
      catalogue: "loading",
      layers: [],
    });
    await drawn(handle);
  });

  it("turns a layer on and off through setLayerEnabled, and says so once each time", async () => {
    const { handle } = await mountedWithLayers();
    await listed(handle);
    const listener = vi.fn();
    handle.layersState.subscribe(listener);

    handle.setLayerEnabled(TILE, true);
    await vi.waitFor(() =>
      expect(handle.layersState.getState().layers[0]).toEqual({
        id: TILE,
        enabled: true,
        status: "on",
      }),
    );
    expect(listener).toHaveBeenCalledTimes(1);

    handle.setLayerEnabled(TILE, false);
    await vi.waitFor(() =>
      expect(handle.layersState.getState().layers[0]?.enabled).toBe(false),
    );
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("returns the same object until something changes, and never calls a listener from subscribe", async () => {
    const { handle } = await mountedWithLayers();
    await listed(handle);
    const first = handle.layersState.getState();
    const listener = vi.fn();
    const stop = handle.layersState.subscribe(listener);
    expect(listener).not.toHaveBeenCalled();
    handle.setLayerEnabled("no-such-layer", true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(handle.layersState.getState()).toBe(first);
    expect(listener).not.toHaveBeenCalled();

    stop();
    handle.setLayerEnabled(TILE, true);
    await vi.waitFor(() =>
      expect(handle.layersState.getState().layers[0]?.enabled).toBe(true),
    );
    expect(listener).not.toHaveBeenCalled();
  });

  it("works when its methods are passed on, as useSyncExternalStore reads them", async () => {
    const { handle } = await mountedWithLayers();
    const { getState, subscribe } = handle.layersState;
    await vi.waitFor(() => expect(getState().catalogue).toBe("ready"));
    expect(typeof subscribe(() => {})).toBe("function");
  });

  it("goes back to loading, with no layers, when the map is destroyed, and its action does nothing", async () => {
    const { handle } = await mountedWithLayers();
    await listed(handle);
    const listener = vi.fn();
    handle.layersState.subscribe(listener);
    handle.destroy();
    expect(handle.layersState.getState()).toEqual({
      catalogue: "loading",
      layers: [],
    });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(() => handle.setLayerEnabled(TILE, true)).not.toThrow();
  });

  it("has no layers when the page gave none", async () => {
    const { handle } = await mountedWithLayers({ tools: ["map-options"] });
    await listed(handle);
    expect(handle.layersState.getState().layers).toEqual([]);
  });
});

describe("setLayerEnabled with a value that is not true or false", () => {
  it.each([
    ["text", "true"],
    ["a number", 1],
    ["nothing", undefined],
    ["null", null],
  ])(
    "refuses %s with a MountMapError and changes nothing",
    async (_name, value) => {
      const { handle } = await mountedWithLayers();
      await listed(handle);
      const first = handle.layersState.getState();

      expect(() => handle.setLayerEnabled(TILE, value as never)).toThrow(
        MountMapError,
      );
      expect(() => handle.setLayerEnabled(TILE, value as never)).toThrow(
        /true or false/,
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(handle.layersState.getState()).toBe(first);
    },
  );

  it("still ignores an id the map does not offer", async () => {
    const { handle } = await mountedWithLayers();
    await listed(handle);
    expect(() => handle.setLayerEnabled("nowhere", false)).not.toThrow();
  });
});
