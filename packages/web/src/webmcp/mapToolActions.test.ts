// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
  createFakeServices,
  type LatLng,
  type SearchResult,
} from "@mapcairn/core";
import type { MapCairnMapElement } from "@mapcairn/map";
import { describe, expect, it, vi } from "vitest";
import { createMapToolActions } from "./mapToolActions";

const PLACE: LatLng = { lat: -33.9249, lng: 18.4241 };

/** The part of the element the actions use, as a stand-in the test can watch. */
function fakeElement() {
  return {
    showResult: vi.fn(),
    chooseBasemap: vi.fn(),
    showMeasurement: vi.fn(),
  } as unknown as MapCairnMapElement;
}

describe("the map tools' actions over the element", () => {
  it("shows a result, extent and all, through the element, as the search box does", () => {
    const element = fakeElement();
    const actions = createMapToolActions(() => element, createFakeServices());
    const result: SearchResult = {
      id: "western-cape",
      label: "Western Cape",
      centre: PLACE,
      bounds: { south: -34.8, west: 17.9, north: -30.3, east: 23.3 },
    };

    actions.flyTo(result);

    expect(element.showResult).toHaveBeenCalledWith(result);
  });

  it("does nothing to an element that is gone", () => {
    const gone = createMapToolActions(() => null, createFakeServices());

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
