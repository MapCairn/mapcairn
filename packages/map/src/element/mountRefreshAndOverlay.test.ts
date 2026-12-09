// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FakeLayerSource,
  type FakeMapAdapter,
  type LayerGeometry,
  SAMPLE_FEED_LAYER,
  SAMPLE_TILE_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import { OVERLAY_ID_PREFIX } from "./hostOverlays";
import { MountMapError } from "./MountMapError";
import type { MapCairnOptions, MapHandle } from "./types";

afterEach(destroyMounted);

const TILE = SAMPLE_TILE_LAYER.id;
const FEED = SAMPLE_FEED_LAYER.id;
const OPTIONS: MapCairnOptions = {
  tools: ["layers"],
  layers: [SAMPLE_TILE_LAYER, SAMPLE_FEED_LAYER],
  services: { layerSource: new FakeLayerSource() },
};
const LINE: LayerGeometry = {
  type: "LineString",
  coordinates: [
    [18.4, -33.9],
    [18.5, -33.8],
  ],
};
const AREA: LayerGeometry = {
  type: "Polygon",
  coordinates: [
    [
      [18.3, -34],
      [18.6, -34],
      [18.6, -33.8],
      [18.3, -34],
    ],
  ],
};

async function mounted(options: MapCairnOptions = OPTIONS) {
  const tools = harness();
  const handle = mountOn(container(), tools, options);
  await drawn(handle);
  await vi.waitFor(() =>
    expect(handle.layersState.getState().catalogue).toBe("ready"),
  );
  const adapter = tools.adapters[0] as FakeMapAdapter;
  return { handle, adapter, tools };
}

const overlayIds = (adapter: FakeMapAdapter) =>
  adapter
    .drawnLayers()
    .map((layer) => layer.id)
    .filter((id) => id.startsWith(OVERLAY_ID_PREFIX));

describe("refreshLayer on a mounted map", () => {
  it("has the adapter request a tile layer that is on again, and no other layer's tiles", async () => {
    const { handle, adapter } = await mounted();
    handle.setLayerEnabled(TILE, true);
    await vi.waitFor(() => expect(adapter.drawnLayers()).toHaveLength(1));
    expect(adapter.refreshedLayers()).toEqual([]);
    handle.refreshLayer?.(TILE);
    await vi.waitFor(() => expect(adapter.refreshedLayers()).toEqual([TILE]));
  });

  it("loads a feed layer that is on again from the source, asking for fresh data", async () => {
    const source = new FakeLayerSource();
    source.setFeatures(FEED, [samplePoint("a")]);
    const handle = mountOn(container(), harness(), {
      ...OPTIONS,
      services: { layerSource: source },
    });
    await drawn(handle);
    await vi.waitFor(() =>
      expect(handle.layersState.getState().catalogue).toBe("ready"),
    );
    handle.setLayerEnabled(FEED, true);
    await vi.waitFor(() => expect(source.requests).toHaveLength(1));
    handle.refreshLayer?.(FEED);
    await vi.waitFor(() => expect(source.requests).toHaveLength(2));
    expect(source.requests[1]).toMatchObject({
      definition: { id: FEED },
      fresh: true,
    });
    expect(source.requests[0]).not.toHaveProperty("fresh");
  });

  it("ignores an id the map does not offer, and a call before the interface has drawn", async () => {
    const tools = harness();
    const handle = mountOn(container(), tools, OPTIONS);
    expect(() => handle.refreshLayer?.(TILE)).not.toThrow();
    await drawn(handle);
    expect(() => handle.refreshLayer?.("no-such-layer")).not.toThrow();
    const adapter = tools.adapters[0] as FakeMapAdapter;
    expect(adapter.refreshedLayers()).toEqual([]);
  });

  it.each([[undefined], [null], [3], [{}]])(
    "throws a MountMapError of kind invalid-option for the id %j",
    async (id) => {
      const { handle } = await mounted();
      const attempt = () => handle.refreshLayer?.(id as never);
      expect(attempt).toThrow(MountMapError);
      expect(attempt).toThrow(/id/);
    },
  );

  it("does nothing after destroy()", async () => {
    const { handle, adapter } = await mounted();
    handle.setLayerEnabled(TILE, true);
    await vi.waitFor(() => expect(adapter.drawnLayers()).toHaveLength(1));
    handle.destroy();
    expect(() => handle.refreshLayer?.(TILE)).not.toThrow();
    expect(adapter.refreshedLayers()).toEqual([]);
  });
});

describe("setOverlay and clearOverlay on a mounted map", () => {
  it("draws the shapes in an overlay of their own, beside the data layers and with no change to them", async () => {
    const { handle, adapter } = await mounted();
    handle.setLayerEnabled(TILE, true);
    await vi.waitFor(() => expect(adapter.drawnLayers()).toHaveLength(1));
    const before = handle.layersState.getState();
    handle.setOverlay?.("edited", { geometries: [LINE, AREA] });
    expect(adapter.drawnLayers()).toMatchObject([
      { id: TILE, kind: "tiles" },
      { id: `${OVERLAY_ID_PREFIX}edited`, kind: "shapes", count: 2 },
    ]);
    expect(handle.layersState.getState()).toBe(before);
  });

  it("clears only the overlay named, and never a data layer", async () => {
    const { handle, adapter } = await mounted();
    handle.setLayerEnabled(TILE, true);
    await vi.waitFor(() => expect(adapter.drawnLayers()).toHaveLength(1));
    handle.setOverlay?.("a", { geometries: [LINE] });
    handle.setOverlay?.("b", { geometries: [LINE] });
    handle.clearOverlay?.("a");
    handle.clearOverlay?.(TILE);
    handle.clearOverlay?.("never-set");
    expect(overlayIds(adapter)).toEqual([`${OVERLAY_ID_PREFIX}b`]);
    expect(adapter.drawnLayers().map((layer) => layer.id)).toContain(TILE);
  });

  it("replaces an overlay that is set again", async () => {
    const { handle, adapter } = await mounted();
    handle.setOverlay?.("a", { geometries: [LINE] });
    handle.setOverlay?.("a", { geometries: [LINE, AREA] });
    expect(adapter.drawnLayers()).toEqual([
      { id: `${OVERLAY_ID_PREFIX}a`, kind: "shapes", count: 2 },
    ]);
  });

  it("copies the shapes, so a later change to the page's own object moves nothing", async () => {
    const { handle, adapter } = await mounted();
    const geometries: LayerGeometry[] = [LINE];
    handle.setOverlay?.("a", { geometries });
    geometries.push(AREA);
    handle.setOverlay?.("b", { geometries: [LINE] });
    expect(adapter.drawnLayers()[0]).toMatchObject({ count: 1 });
  });

  it("is still drawn after a basemap change", async () => {
    const { handle, adapter } = await mounted();
    handle.setOverlay?.("a", { geometries: [LINE] });
    handle.update({ basemap: "liberty" });
    await vi.waitFor(() => expect(adapter.setBasemap).toHaveBeenCalled());
    expect(overlayIds(adapter)).toEqual([`${OVERLAY_ID_PREFIX}a`]);
  });

  it("draws an overlay set before the map was ready, once it is", async () => {
    const tools = harness();
    const handle = mountOn(container(), tools, OPTIONS);
    handle.setOverlay?.("early", { geometries: [LINE] });
    handle.setOverlay?.("later-cleared", { geometries: [LINE] });
    handle.clearOverlay?.("later-cleared");
    await drawn(handle);
    const adapter = tools.adapters[0] as FakeMapAdapter;
    expect(overlayIds(adapter)).toEqual([`${OVERLAY_ID_PREFIX}early`]);
  });

  it("is not a feature the person can tap, and not a layer of the map's list", async () => {
    const { handle, adapter } = await mounted();
    handle.setOverlay?.("a", { geometries: [AREA] });
    expect(handle.layersState.getState().layers.map((l) => l.id)).toEqual([
      TILE,
      FEED,
    ]);
    expect(adapter.featuresAt({ x: 1, y: 1 })).toEqual([]);
  });

  it("does nothing after destroy(), so no overlay is drawn or cleared on what is left", async () => {
    const { handle, adapter } = await mounted();
    handle.setOverlay?.("a", { geometries: [LINE] });
    handle.destroy();
    expect(() =>
      handle.setOverlay?.("b", { geometries: [LINE] }),
    ).not.toThrow();
    expect(() => handle.clearOverlay?.("a")).not.toThrow();
    expect(overlayIds(adapter)).toEqual([`${OVERLAY_ID_PREFIX}a`]);
  });

  it("throws a MountMapError of kind invalid-option for a bad id or shape, and draws nothing", async () => {
    const { handle, adapter } = await mounted();
    const cases: [unknown, unknown][] = [
      ["", { geometries: [LINE] }],
      ["a", undefined],
      ["a", { geometries: "x" }],
      ["a", { geometries: [{ type: "Point", coordinates: [1, 2] }] }],
      ["a", { geometries: [{ type: "LineString", coordinates: [[1, 2]] }] }],
    ];
    for (const [id, overlay] of cases) {
      let error: unknown;
      try {
        handle.setOverlay?.(id as never, overlay as never);
      } catch (caught) {
        error = caught;
      }
      expect(error).toBeInstanceOf(MountMapError);
      expect((error as MountMapError).kind).toBe("invalid-option");
    }
    expect(overlayIds(adapter)).toEqual([]);
  });

  it("throws for a bad id to clear", async () => {
    const { handle } = await mounted();
    expect(() => handle.clearOverlay?.("" as never)).toThrow(MountMapError);
  });

  it("refuses bad input even when the map has not drawn yet", () => {
    const handle = mountOn(container(), harness(), OPTIONS);
    expect(() =>
      handle.setOverlay?.("a", { geometries: "x" } as never),
    ).toThrow(MountMapError);
  });
});

describe("the feed's own data is untouched by an overlay", () => {
  it("keeps a feed layer's points while overlays come and go", async () => {
    const tools = harness();
    const handle: MapHandle = mountOn(container(), tools, OPTIONS);
    await drawn(handle);
    const adapter = tools.adapters[0] as FakeMapAdapter;
    adapter.setFeatureLayer(FEED, [
      {
        id: samplePoint("a").id,
        position: { lat: 0, lng: 0 },
        colour: "#000000",
        radius: 5,
        shape: "circle",
      },
    ]);
    handle.setOverlay?.("a", { geometries: [LINE] });
    handle.clearOverlay?.("a");
    expect(adapter.drawnLayers()).toEqual([
      { id: FEED, kind: "features", count: 1 },
    ]);
  });
});
