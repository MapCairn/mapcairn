// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  createMessageStore,
  FakeLayerCatalog,
  type LatLng,
  type LayerDefinition,
  SAMPLE_FEED_LAYER,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { createInterfaceBridge } from "./interfaceBridge";
import { wireInterface } from "./interfaceWiring";
import { createMountSessions } from "./mountSessions";
import { NO_LAYERS } from "./stores";

const FEED = SAMPLE_FEED_LAYER.id;
const POINTS: readonly LatLng[] = [
  { lat: 10, lng: 10 },
  { lat: 10, lng: 11 },
  { lat: 11, lng: 11 },
];

function made(
  canDraw = true,
  layers: readonly LayerDefinition[] = [SAMPLE_FEED_LAYER],
  started = true,
) {
  const services = createFakeServices({
    layers: new FakeLayerCatalog(layers),
  });
  const messageStore = createMessageStore(services);
  const sessions = createMountSessions({
    services,
    messageStore,
    label: undefined,
    draw: {
      active: () => false,
      getAdapter: () => null,
      linkedShapes: () => undefined,
      linkState: () => ({}),
    },
    layers: { initial: undefined },
  });
  const controller = {
    layersChanged: vi.fn(),
    openDraw: vi.fn(),
    closeDraw: vi.fn(),
    closeDrawQuietly: vi.fn(),
  };
  const focus = { inside: true };
  const bridge = createInterfaceBridge();
  const stopLayers = sessions.layers.connect();
  let stopWiring = () => {};
  const start = () => {
    stopWiring = wireInterface({
      controller,
      bridge,
      sessions,
      canDraw,
      focusInside: () => focus.inside,
    });
  };
  if (started) {
    start();
  }
  return {
    start,
    focus,
    controller,
    bridge,
    sessions,
    services,
    stop: () => {
      stopWiring();
      stopLayers();
      sessions.dispose();
    },
  };
}

describe("wiring the interface to the handle and the controller", () => {
  it("tells the controller what the layers put in the link, at once", () => {
    const { controller, stop } = made();
    expect(controller.layersChanged).toHaveBeenCalledTimes(1);
    expect(controller.layersChanged).toHaveBeenCalledWith({
      enabled: [],
      controls: {},
    });
    stop();
  });

  it("tells it again when a layer is turned on, and not when nothing in the link changes", () => {
    const { controller, sessions, stop } = made();
    sessions.layers.setEnabled(FEED, true);
    expect(controller.layersChanged).toHaveBeenCalledTimes(2);
    expect(controller.layersChanged).toHaveBeenLastCalledWith(
      expect.objectContaining({ enabled: [FEED] }),
    );
    sessions.layers.reportTilesSlow(FEED, "a");
    expect(controller.layersChanged).toHaveBeenCalledTimes(2);
    stop();
  });

  it("hears a layer that a page turns on while the first layers are published", () => {
    const { controller, bridge, sessions, start, stop } = made(
      true,
      undefined,
      false,
    );
    let asked = false;
    bridge.layers.subscribe(() => {
      if (!asked) {
        asked = true;
        sessions.layers.setEnabled(FEED, true);
      }
    });
    start();
    expect(bridge.layers.getState().layers[0]).toMatchObject({
      id: FEED,
      enabled: true,
    });
    expect(controller.layersChanged).toHaveBeenLastCalledWith(
      expect.objectContaining({ enabled: [FEED] }),
    );
    stop();
  });

  it("publishes each layer's id, whether it is on and its status to the handle", () => {
    const { bridge, sessions, stop } = made();
    expect(bridge.layers.getState().layers).toEqual([
      { id: FEED, enabled: false, status: "off" },
    ]);
    sessions.layers.setEnabled(FEED, true);
    expect(bridge.layers.getState().layers[0]).toMatchObject({
      id: FEED,
      enabled: true,
    });
    stop();
  });

  it("lends the handle the layers' switch", () => {
    const { bridge, sessions, stop } = made();
    bridge.setLayerEnabled(FEED, true);
    expect(sessions.layers.getSnapshot().state.enabled).toContain(FEED);
    stop();
  });

  it("lends the handle the refresh of a layer", () => {
    const { bridge, sessions, stop } = made();
    bridge.refreshLayer(FEED);
    expect(sessions.layers.getSnapshot().state.refreshes).toEqual({
      [FEED]: 1,
    });
    stop();
  });

  it("lends the handle a measurement: it opens Draw and shows the points as an unfinished area", () => {
    const { bridge, controller, sessions, stop } = made();
    bridge.showMeasurement("area", POINTS);
    expect(controller.openDraw).toHaveBeenCalledTimes(1);
    const { shapes, mode } = sessions.draw.getSnapshot().state;
    expect(mode).toBe("polygon");
    expect(shapes).toHaveLength(1);
    expect(shapes[0]).toMatchObject({
      kind: "polygon",
      done: false,
      vertices: POINTS,
    });
    stop();
  });

  it("shows a distance as an unfinished line", () => {
    const { bridge, sessions, stop } = made();
    bridge.showMeasurement("distance", POINTS);
    expect(sessions.draw.getSnapshot().state.shapes[0]).toMatchObject({
      kind: "line",
      done: false,
    });
    stop();
  });

  it("copies the points it is given, so a later change to them is not the shape's", () => {
    const { bridge, sessions, stop } = made();
    const mutable = [{ lat: 5, lng: 5, extra: "x" }];
    bridge.showMeasurement("distance", mutable);
    expect(sessions.draw.getSnapshot().state.shapes[0]?.vertices).toEqual([
      { lat: 5, lng: 5 },
    ]);
    stop();
  });

  it("lends no measurement to a map without Draw", () => {
    const { bridge, controller, sessions, stop } = made(false);
    bridge.showMeasurement("area", POINTS);
    expect(controller.openDraw).not.toHaveBeenCalled();
    expect(sessions.draw.getSnapshot().state.shapes).toEqual([]);
    stop();
  });

  it("closes Draw and returns focus to it when focus is inside the map", () => {
    const { bridge, controller, stop } = made();
    bridge.closeMeasurement();
    expect(controller.closeDraw).toHaveBeenCalledTimes(1);
    expect(controller.closeDrawQuietly).not.toHaveBeenCalled();
    stop();
  });

  it("closes Draw without moving focus when focus is outside the map", () => {
    const { bridge, controller, focus, stop } = made();
    focus.inside = false;
    bridge.closeMeasurement();
    expect(controller.closeDrawQuietly).toHaveBeenCalledTimes(1);
    expect(controller.closeDraw).not.toHaveBeenCalled();
    stop();
  });

  it("lends no way to close Draw to a map without it", () => {
    const { bridge, controller, stop } = made(false);
    bridge.closeMeasurement();
    expect(controller.closeDraw).not.toHaveBeenCalled();
    expect(controller.closeDrawQuietly).not.toHaveBeenCalled();
    stop();
  });

  it.each([
    [SAMPLE_FEED_LAYER, SAMPLE_TILE_LAYER],
    [SAMPLE_TILE_LAYER, SAMPLE_FEED_LAYER],
  ])(
    "publishes the layers in the order the catalog lists them, not sorted by name",
    (first, second) => {
      const { bridge, stop } = made(true, [first, second]);
      expect(bridge.layers.getState().layers.map(({ id }) => id)).toEqual([
        first.id,
        second.id,
      ]);
      stop();
    },
  );

  it("keeps the published layers in catalog order when the language changes", () => {
    const { bridge, services, sessions, stop } = made(true, [
      SAMPLE_FEED_LAYER,
      SAMPLE_TILE_LAYER,
    ]);
    const ids = () => bridge.layers.getState().layers.map(({ id }) => id);
    const catalogOrder = [SAMPLE_FEED_LAYER.id, SAMPLE_TILE_LAYER.id];
    expect(ids()).toEqual(catalogOrder);

    services.settings.set({ language: "af" });
    sessions.layers.setEnabled(FEED, true);

    expect(ids()).toEqual(catalogOrder);
    stop();
  });

  it("takes everything back when it is let go", () => {
    const { bridge, controller, sessions, stop } = made();
    sessions.layers.setEnabled(FEED, true);
    const calls = controller.layersChanged.mock.calls.length;
    stop();
    expect(bridge.layers.getState()).toBe(NO_LAYERS);
    bridge.setLayerEnabled(FEED, false);
    expect(sessions.layers.getSnapshot().state.enabled).toContain(FEED);
    sessions.layers.setEnabled(FEED, false);
    expect(controller.layersChanged).toHaveBeenCalledTimes(calls);
  });
});
