// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { createInterfaceBridge } from "./interfaceBridge";
import { type MapLayersState, NO_LAYERS } from "./stores";

const ONE: MapLayersState = {
  catalogue: "ready",
  layers: [{ id: "a", enabled: false, status: "off" }],
};

function actions() {
  return {
    setLayerEnabled: vi.fn(),
    showMeasurement: vi.fn(),
    closeMeasurement: vi.fn(),
    refreshLayer: vi.fn(),
  };
}

const POINTS = [{ lat: 1, lng: 2 }];

describe("the interface bridge", () => {
  it("holds no layers and does nothing before the interface connects", () => {
    const bridge = createInterfaceBridge();
    bridge.publishLayers(ONE);
    bridge.setLayerEnabled("a", true);
    bridge.showMeasurement("distance", POINTS);
    bridge.closeMeasurement();
    bridge.refreshLayer("a");
    expect(bridge.layers.getState()).toBe(NO_LAYERS);
  });

  it("passes the call to the action it was lent and keeps the layers reported", () => {
    const bridge = createInterfaceBridge();
    const lent = actions();
    bridge.connect(lent);
    bridge.publishLayers(ONE);
    bridge.setLayerEnabled("a", true);
    bridge.showMeasurement("area", POINTS);
    bridge.closeMeasurement();
    bridge.refreshLayer("a");
    expect(lent.closeMeasurement).toHaveBeenCalledOnce();
    expect(lent.refreshLayer).toHaveBeenCalledWith("a");
    expect(bridge.layers.getState()).toBe(ONE);
    expect(lent.setLayerEnabled).toHaveBeenCalledWith("a", true);
    expect(lent.showMeasurement).toHaveBeenCalledWith("area", POINTS);
  });

  it("forgets the layers and the actions when the interface lets go", () => {
    const bridge = createInterfaceBridge();
    const lent = actions();
    const letGo = bridge.connect(lent);
    bridge.publishLayers(ONE);
    letGo();
    expect(bridge.layers.getState()).toBe(NO_LAYERS);
    bridge.setLayerEnabled("a", true);
    bridge.showMeasurement("distance", POINTS);
    bridge.closeMeasurement();
    bridge.refreshLayer("a");
    expect(lent.refreshLayer).not.toHaveBeenCalled();
    expect(lent.closeMeasurement).not.toHaveBeenCalled();
    expect(lent.setLayerEnabled).not.toHaveBeenCalled();
    expect(lent.showMeasurement).not.toHaveBeenCalled();
  });

  it("keeps what a newer connection holds when an older one lets go late", () => {
    const bridge = createInterfaceBridge();
    const letGoFirst = bridge.connect(actions());
    const second = actions();
    bridge.connect(second);
    bridge.publishLayers(ONE);
    letGoFirst();
    expect(bridge.layers.getState()).toBe(ONE);
    bridge.setLayerEnabled("a", true);
    expect(second.setLayerEnabled).toHaveBeenCalledOnce();
  });
});
