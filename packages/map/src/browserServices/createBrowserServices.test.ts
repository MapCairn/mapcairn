// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeMapAdapterFactory,
  EN_GB_CATALOGUE,
  FakeSearchProvider,
  MemorySettingsStore,
  THEME_STORAGE_KEY,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBrowserServices } from "./createBrowserServices";

const createMapAdapter = createFakeMapAdapterFactory();

describe("createBrowserServices", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("uses the map adapter it is given", () => {
    expect(createBrowserServices({ createMapAdapter }).createMapAdapter).toBe(
      createMapAdapter,
    );
  });

  it("asks the browser for the position", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      geolocation: {
        getCurrentPosition: (done: PositionCallback) =>
          done({
            coords: { latitude: -25.75, longitude: 28.19, accuracy: 12 },
            timestamp: 1,
          } as GeolocationPosition),
        watchPosition: () => 1,
        clearWatch: () => {},
      },
    });

    const { location } = createBrowserServices({ createMapAdapter });

    expect((await location.locate()).position).toEqual({
      lat: -25.75,
      lng: 28.19,
    });
  });

  it("keeps a setting for the next visit", () => {
    createBrowserServices({ createMapAdapter }).settings.set({ theme: "dark" });

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(
      createBrowserServices({ createMapAdapter }).settings.get().theme,
    ).toBe("dark");
  });

  it("makes a link to the page it is on", () => {
    expect(createBrowserServices({ createMapAdapter }).url.link({})).toContain(
      location.origin,
    );
  });

  it("speaks English and offers no layers until the host gives some", () => {
    const { messages, layers } = createBrowserServices({ createMapAdapter });

    expect(messages.t("app.tryAgain", {})).toBe(
      EN_GB_CATALOGUE["app.tryAgain"],
    );
    expect(layers.getState()).toMatchObject({ status: "ready", layers: [] });
  });

  it("brings no search, suggestions or routing: whose service to use is the host's decision", () => {
    const services = createBrowserServices({ createMapAdapter });

    expect(services.search).toBeUndefined();
    expect(services.suggestions).toBeUndefined();
    expect(services.routing).toBeUndefined();
  });

  it("uses what the host passes in place of its own, and ignores an undefined member", () => {
    const search = new FakeSearchProvider();
    const settings = new MemorySettingsStore();

    const services = createBrowserServices({
      createMapAdapter,
      search,
      settings,
      clipboard: undefined,
    });

    expect(services.search).toBe(search);
    expect(services.settings).toBe(settings);
    expect(services.clipboard).toBeDefined();
  });

  it("gives each call its own services, so two maps share none", () => {
    expect(createBrowserServices({ createMapAdapter }).settings).not.toBe(
      createBrowserServices({ createMapAdapter }).settings,
    );
  });

  it("can be built where there is no window, as a server render does", () => {
    for (const name of ["window", "document", "navigator", "localStorage"]) {
      vi.stubGlobal(name, undefined);
    }

    expect(() => createBrowserServices({ createMapAdapter })).not.toThrow();
  });
});
