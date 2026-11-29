// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
  createFakeServices,
  type LatLng,
} from "@mapcairn/core";
import type { MapCairnMapElement, MapHandle } from "@mapcairn/map";
import { describe, expect, it, vi } from "vitest";
import { createMapToolActions, RESULT_ZOOM } from "./mapToolActions";

const PLACE: LatLng = { lat: -33.9249, lng: 18.4241 };

/**
 * The part of the element the actions use, as a stand-in the test can watch.
 * `null` is an element whose map has not drawn.
 */
function fakeElement(handle: Partial<MapHandle> | null = {}) {
  return {
    map: handle ?? undefined,
    chooseBasemap: vi.fn(),
    showMeasurement: vi.fn(),
  } as unknown as MapCairnMapElement;
}

describe("the map tools' actions over the element", () => {
  it("moves to a result's centre at the result zoom through the handle", () => {
    const setView = vi.fn();
    const actions = createMapToolActions(
      () => fakeElement({ setView }),
      createFakeServices(),
    );

    actions.flyTo({ id: "cape-town", label: "Cape Town", centre: PLACE });

    expect(setView).toHaveBeenCalledWith({ center: PLACE, zoom: RESULT_ZOOM });
  });

  it("does nothing to a map that has not drawn, or an element that is gone", () => {
    const withoutMap = createMapToolActions(
      () => fakeElement(null),
      createFakeServices(),
    );
    const gone = createMapToolActions(() => null, createFakeServices());

    expect(() =>
      withoutMap.flyTo({ id: "cape-town", label: "Cape Town", centre: PLACE }),
    ).not.toThrow();
    expect(() =>
      gone.flyTo({ id: "cape-town", label: "Cape Town", centre: PLACE }),
    ).not.toThrow();
    expect(() => gone.chooseBasemap("streets")).not.toThrow();
    expect(() => gone.showMeasurement("area", [])).not.toThrow();
  });

  it("chooses a basemap and shows a measurement through the element, which saves the choice and opens the tool", () => {
    const element = fakeElement();
    const actions = createMapToolActions(() => element, createFakeServices());

    actions.chooseBasemap("satellite");
    actions.showMeasurement("distance", [PLACE]);

    expect(element.chooseBasemap).toHaveBeenCalledWith("satellite");
    expect(element.showMeasurement).toHaveBeenCalledWith("distance", [PLACE]);
  });

  it("writes the theme choice to the settings, as Settings does", () => {
    const services = createFakeServices();
    const actions = createMapToolActions(() => null, services);

    actions.setTheme("dark");

    expect(services.settings.get().theme).toBe("dark");
  });

  it("reads the units from the settings when asked, not when it was made", () => {
    const services = createFakeServices();
    const actions = createMapToolActions(() => null, services);
    services.settings.set({ units: "imperial" });

    expect(actions.getUnits()).toBe("imperial");
  });

  it("offers the basemaps the services offer, else the built-in ones", () => {
    const own = createFakeServices();
    expect(createMapToolActions(() => null, own).basemaps).toBe(
      own.basemaps ?? BUILT_IN_BASEMAP_CATALOGUE,
    );
    const none = { ...createFakeServices(), basemaps: undefined };
    expect(createMapToolActions(() => null, none).basemaps).toBe(
      BUILT_IN_BASEMAP_CATALOGUE,
    );
  });
});
