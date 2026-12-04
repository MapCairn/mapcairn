// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createMessageStore,
  FakeLayerCatalogue,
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
  canMeasure = true,
  layers: readonly LayerDefinition[] = [SAMPLE_FEED_LAYER],
) {
  const services = createFakeServices({
    layers: new FakeLayerCatalogue(layers),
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
    },
    layers: { initial: undefined },
  });
  const controller = { layersChanged: vi.fn(), openMeasure: vi.fn() };
  const bridge = createInterfaceBridge();
  const stopLayers = sessions.layers.connect();
  const stop = wireInterface({
    controller,
    bridge,
    sessions,
    canMeasure,
  });
  return {
    controller,
    bridge,
    sessions,
    services,
    stop: () => {
      stop();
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

  it("lends the handle a measurement: it opens the tool, sets the mode and replaces the points", () => {
    const { bridge, controller, sessions, stop } = made();
    sessions.measure.addPoint({ lat: 1, lng: 1 });
    bridge.showMeasurement("area", POINTS);
    expect(controller.openMeasure).toHaveBeenCalledTimes(1);
    expect(sessions.measure.getSnapshot()).toMatchObject({
      mode: "area",
      points: POINTS,
    });
    stop();
  });

  it("copies the points it is given, so a later change to them is not the measurement's", () => {
    const { bridge, sessions, stop } = made();
    const mutable = [{ lat: 5, lng: 5, extra: "x" }];
    bridge.showMeasurement("distance", mutable);
    expect(sessions.measure.getSnapshot().points).toEqual([{ lat: 5, lng: 5 }]);
    stop();
  });

  it("lends no measurement to a map without the tool", () => {
    const { bridge, controller, sessions, stop } = made(false);
    bridge.showMeasurement("area", POINTS);
    expect(controller.openMeasure).not.toHaveBeenCalled();
    expect(sessions.measure.getSnapshot().points).toEqual([]);
    stop();
  });

  it.each([
    [SAMPLE_FEED_LAYER, SAMPLE_TILE_LAYER],
    [SAMPLE_TILE_LAYER, SAMPLE_FEED_LAYER],
  ])(
    "publishes the layers in the order the catalogue lists them, not sorted by name",
    (first, second) => {
      const { bridge, stop } = made(true, [first, second]);
      expect(bridge.layers.getState().layers.map(({ id }) => id)).toEqual([
        first.id,
        second.id,
      ]);
      stop();
    },
  );

  it("keeps the published layers in catalogue order when the language changes", () => {
    const { bridge, services, sessions, stop } = made(true, [
      SAMPLE_FEED_LAYER,
      SAMPLE_TILE_LAYER,
    ]);
    const ids = () => bridge.layers.getState().layers.map(({ id }) => id);
    const catalogueOrder = [SAMPLE_FEED_LAYER.id, SAMPLE_TILE_LAYER.id];
    expect(ids()).toEqual(catalogueOrder);

    services.settings.set({ language: "af" });
    sessions.layers.setEnabled(FEED, true);

    expect(ids()).toEqual(catalogueOrder);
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
