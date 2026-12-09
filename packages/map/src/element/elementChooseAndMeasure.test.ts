// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createFakeServices, MemorySettingsStore } from "@mapcairn/core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { defineMapCairnElement } from "./defineMapCairnElement";
import { destroyMounted, drawn, harness } from "./elementTestHarness";
import type { MapCairnMapElement } from "./elementTypes";
import type { MapHandle } from "./types";

afterEach(destroyMounted);

let counter = 0;

/** An element of `map`'s own definition on fake services, with the tools named. */
function drawnElement(tools: string) {
  counter += 1;
  const name = `test-choose-measure-${counter}`;
  defineMapCairnElement(name);
  const element = document.createElement(name) as MapCairnMapElement;
  element.getBoundingClientRect = () =>
    ({ height: 300, width: 400 }) as DOMRect;
  element.setAttribute("tools", tools);
  const tool = harness();
  const settings = new MemorySettingsStore();
  element.services = createFakeServices({
    settings,
    createMapAdapter: tool.dependencies.createMapAdapter,
  });
  return { element, settings, adapters: tool.adapters };
}

/** The most the first load of the interface, compiled as it is asked for, may take on a busy machine. */
const FIRST_LOAD_TIMEOUT_MS = 30_000;

// Only the first map here waits for the code that is fetched apart, so one is
// drawn outside any test's own limit.
beforeAll(async () => {
  const { element } = drawnElement("layers");
  document.body.append(element);
  await vi.waitFor(() => expect(element.map).toBeDefined(), {
    timeout: FIRST_LOAD_TIMEOUT_MS,
  });
  destroyMounted();
  element.remove();
}, FIRST_LOAD_TIMEOUT_MS);

describe("chooseBasemap on the element", () => {
  it("saves the choice through the map it draws", async () => {
    const { element, settings, adapters } = drawnElement("layers");
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());
    await vi.waitFor(() => expect(adapters).toHaveLength(1));

    element.chooseBasemap("liberty");

    await vi.waitFor(() => expect(settings.get().basemapId).toBe("liberty"));
  });

  it("does nothing while it has no map", () => {
    const { element, settings } = drawnElement("layers");
    expect(() => element.chooseBasemap("liberty")).not.toThrow();
    expect(settings.get().basemapId).toBeNull();
  });

  it("sends mapcairn-error, and does not throw, for a basemap the map does not offer", async () => {
    const { element, settings } = drawnElement("layers");
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());
    const errors = vi.fn();
    element.addEventListener("mapcairn-error", errors);
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => element.chooseBasemap("nowhere")).not.toThrow();

    expect(errors).toHaveBeenCalledTimes(1);
    expect(settings.get().basemapId).toBeNull();
  });
});

describe("showMeasurement on the element", () => {
  const READOUT = '[data-testid="draw-measure"]';
  const LINE = [
    { lat: 10, lng: 10 },
    { lat: 10, lng: 11 },
  ];

  it("opens Draw with the points", async () => {
    const { element } = drawnElement("draw");
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());
    // The interface lends the action when the engine has mounted. A Draw
    // button can be in the page a moment before, and a call then does nothing.
    await drawn(element.map as MapHandle);

    element.showMeasurement("distance", LINE);

    await vi.waitFor(() =>
      expect(element.querySelector(READOUT)?.textContent).toMatch(/km/),
    );
  });

  it("does nothing while it has no map", () => {
    const { element } = drawnElement("draw");
    expect(() => element.showMeasurement("distance", LINE)).not.toThrow();
  });

  it("has closeMeasurement before it has a map, and calling it then sends no error", () => {
    const { element } = drawnElement("draw");
    const errors = vi.fn();
    element.addEventListener("mapcairn-error", errors);

    expect(element.closeMeasurement).toBeTypeOf("function");
    element.closeMeasurement?.();

    expect(errors).not.toHaveBeenCalled();
  });

  it("closes Draw with closeMeasurement and drops the shape the page showed", async () => {
    const { element } = drawnElement("draw");
    expect(typeof element.closeMeasurement).toBe("function");
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());
    await drawn(element.map as MapHandle);
    element.showMeasurement("distance", LINE);
    await vi.waitFor(() =>
      expect(element.querySelector(READOUT)?.textContent).toMatch(/km/),
    );

    element.closeMeasurement?.();

    await vi.waitFor(() => expect(element.querySelector(READOUT)).toBeNull());
  });

  it("sends mapcairn-error, and does not throw, for a mode that is not one", async () => {
    const { element } = drawnElement("draw");
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());
    const errors = vi.fn();
    element.addEventListener("mapcairn-error", errors);
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() =>
      element.showMeasurement("volume" as never, LINE),
    ).not.toThrow();

    expect(errors).toHaveBeenCalledTimes(1);
  });
});
