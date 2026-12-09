// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  DEFAULT_FAKE_VIEW,
  FAKE_RASTER_BASEMAP,
  FakeMapAdapter,
  FakeMapHost,
  type LayerGeometry,
  type MapMountOptions,
  type MapShapes,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { createAdapterTap } from "./adapterTap";
import { createHostOverlays, OVERLAY_ID_PREFIX } from "./hostOverlays";

const OPTIONS: MapMountOptions = {
  view: DEFAULT_FAKE_VIEW,
  basemap: FAKE_RASTER_BASEMAP,
  reducedMotion: false,
};

const LINE: LayerGeometry = {
  type: "LineString",
  coordinates: [
    [18.4, -33.9],
    [18.5, -33.8],
  ],
};

function setup() {
  const tap = createAdapterTap(DEFAULT_FAKE_VIEW);
  const overlays = createHostOverlays(tap);
  const mount = async (adapter = new FakeMapAdapter()) => {
    await tap
      .wrap(() => adapter)()
      .mount(new FakeMapHost(), OPTIONS);
    return adapter;
  };
  return { tap, overlays, mount };
}

describe("the page's overlays", () => {
  it("draws shapes under an id no layer can have, in the overlay's own look: a dashed line, not only a colour", async () => {
    const { overlays, mount } = setup();
    const adapter = await mount();
    const set = vi.spyOn(adapter, "setShapeLayer");
    overlays.set("edited", [LINE]);
    expect(set).toHaveBeenCalledOnce();
    const [id, shapes] = set.mock.calls[0] as [string, MapShapes];
    expect(id).toBe(`${OVERLAY_ID_PREFIX}edited`);
    expect(id).toContain(":");
    expect(shapes).toMatchObject({
      geometries: [LINE],
      dash: "dashed",
      lineWidth: 3,
    });
    expect(shapes.colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(adapter.drawnLayers()).toEqual([
      { id: `${OVERLAY_ID_PREFIX}edited`, kind: "shapes", count: 1 },
    ]);
  });

  it("replaces an overlay that is set again, and clears only the one named", async () => {
    const { overlays, mount } = setup();
    const adapter = await mount();
    adapter.setFeatureLayer("quakes", []);
    overlays.set("a", [LINE]);
    overlays.set("b", [LINE, LINE]);
    overlays.set("a", [LINE, LINE, LINE]);
    expect(adapter.drawnLayers()).toEqual([
      { id: `${OVERLAY_ID_PREFIX}b`, kind: "shapes", count: 2 },
      { id: `${OVERLAY_ID_PREFIX}a`, kind: "shapes", count: 3 },
      { id: "quakes", kind: "features", count: 0 },
    ]);
    overlays.clear("a");
    expect(adapter.drawnLayers().map((layer) => layer.id)).toEqual([
      `${OVERLAY_ID_PREFIX}b`,
      "quakes",
    ]);
  });

  it("does nothing to clear an overlay that was never set", async () => {
    const { overlays, mount } = setup();
    const adapter = await mount();
    const remove = vi.spyOn(adapter, "removeLayer");
    overlays.clear("never");
    expect(remove).not.toHaveBeenCalled();
  });

  it("holds what was set before the engine was drawing, and draws it once the map has mounted", async () => {
    const { overlays, mount } = setup();
    overlays.set("early", [LINE]);
    overlays.set("gone", [LINE]);
    overlays.clear("gone");
    const adapter = await mount();
    expect(adapter.drawnLayers()).toEqual([
      { id: `${OVERLAY_ID_PREFIX}early`, kind: "shapes", count: 1 },
    ]);
  });

  it("gives every overlay to an adapter that replaces the one that went, as after a retry", async () => {
    const { overlays, mount } = setup();
    const first = await mount();
    overlays.set("a", [LINE]);
    overlays.set("b", [LINE]);
    first.destroy();
    const second = await mount();
    expect(second.drawnLayers().map((layer) => layer.id)).toEqual([
      `${OVERLAY_ID_PREFIX}a`,
      `${OVERLAY_ID_PREFIX}b`,
    ]);
  });

  it("draws nothing once released, and forgets what it held", async () => {
    const { overlays, mount } = setup();
    overlays.set("a", [LINE]);
    overlays.release();
    const adapter = await mount();
    expect(adapter.drawnLayers()).toEqual([]);
    expect(() => overlays.set("b", [LINE])).not.toThrow();
    expect(adapter.drawnLayers()).toEqual([]);
  });
});
