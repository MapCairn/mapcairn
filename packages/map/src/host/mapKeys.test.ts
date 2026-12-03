// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  FakeMessageCatalogue,
  type MapAdapter,
  type MapKeyAction,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import {
  createUserZoomListeners,
  keyboardInstructions,
  runKeyAction,
} from "./mapKeys";

function fakeAdapter() {
  return {
    panBy: vi.fn(),
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    rotateBy: vi.fn(),
    resetBearing: vi.fn(),
  };
}

function run(action: MapKeyAction) {
  const adapter = fakeAdapter();
  const handlers = {
    onDropPinKey: vi.fn(),
    onIdentifyKey: vi.fn(),
    onEscape: vi.fn(),
    onUserZoom: vi.fn(),
  };
  runKeyAction(adapter as unknown as MapAdapter, action, handlers);
  return { adapter, handlers };
}

describe("runKeyAction", () => {
  it("pans, rotates and resets the bearing on the adapter, without counting a zoom", () => {
    expect(
      run({ type: "pan", dx: 3, dy: -4 }).adapter.panBy,
    ).toHaveBeenCalledWith(3, -4);
    expect(
      run({ type: "rotate", degrees: 15 }).adapter.rotateBy,
    ).toHaveBeenCalledWith(15);
    const reset = run({ type: "resetBearing" });
    expect(reset.adapter.resetBearing).toHaveBeenCalled();
    expect(reset.handlers.onUserZoom).not.toHaveBeenCalled();
  });

  it("zooms on the adapter and tells the host the person zoomed", () => {
    const zoomIn = run({ type: "zoomIn" });
    const zoomOut = run({ type: "zoomOut" });

    expect(zoomIn.adapter.zoomIn).toHaveBeenCalled();
    expect(zoomIn.handlers.onUserZoom).toHaveBeenCalledTimes(1);
    expect(zoomOut.adapter.zoomOut).toHaveBeenCalled();
    expect(zoomOut.handlers.onUserZoom).toHaveBeenCalledTimes(1);
  });

  it("hands the pin, identify and escape keys to the host", () => {
    expect(run({ type: "dropPin" }).handlers.onDropPinKey).toHaveBeenCalled();
    expect(run({ type: "identify" }).handlers.onIdentifyKey).toHaveBeenCalled();
    expect(run({ type: "escape" }).handlers.onEscape).toHaveBeenCalled();
  });

  it("does nothing for a pin, identify or escape key the host has no handler for", () => {
    const adapter = fakeAdapter() as unknown as MapAdapter;

    expect(() => {
      runKeyAction(adapter, { type: "dropPin" }, { onUserZoom: () => {} });
      runKeyAction(adapter, { type: "identify" }, { onUserZoom: () => {} });
      runKeyAction(adapter, { type: "escape" }, { onUserZoom: () => {} });
    }).not.toThrow();
  });
});

describe("keyboardInstructions", () => {
  it("says the map's keys, then the host's own, as plain sentences", () => {
    const messages = new FakeMessageCatalogue();

    const text = keyboardInstructions(
      messages,
      [{ keys: "P", description: "Drops a pin" }],
      {},
    );

    expect(text).toContain("P");
    expect(text).toContain("Drops a pin");
    expect(text.endsWith("Drops a pin.")).toBe(true);
  });
});

describe("createUserZoomListeners", () => {
  it("calls every listener on notify, and none after it unsubscribes", () => {
    const listeners = createUserZoomListeners();
    const first = vi.fn();
    const second = vi.fn();
    listeners.subscribe(first);
    const stop = listeners.subscribe(second);

    listeners.notify();
    stop();
    listeners.notify();

    expect(first).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("lets a listener unsubscribe itself while it is called", () => {
    const listeners = createUserZoomListeners();
    const later = vi.fn();
    const stop = listeners.subscribe(() => stop());
    listeners.subscribe(later);

    listeners.notify();

    expect(later).toHaveBeenCalledTimes(1);
  });
});
