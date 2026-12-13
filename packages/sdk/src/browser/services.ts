// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  FakeClipboard,
  FakeLayerSource,
  FakeLocationProvider,
  FakeSearchProvider,
  type MapAdapterFactory,
  MemorySettingsStore,
  MemoryUrlState,
  type Services,
} from "@mapcairn/core";
import type { MapDefaults } from "@mapcairn/map";
import { BrowserDevicePreferences } from "./BrowserDevicePreferences";
import { BrowserFileSaver } from "./BrowserFileSaver";
import { BrowserThemeSource } from "./BrowserThemeSource";

/** The attribute the theme source writes on the map's element. */
const THEME_ATTRIBUTE_NAME = "data-theme";

/** The providers a page may write that a fake stands in for when it does not. */
const PAGE_PROVIDERS_WITH_FAKES = [
  "search",
  "location",
  "layerSource",
] as const satisfies readonly (keyof Services)[];

/**
 * The defaults of the browser bundle, which its element and `mountMap` draw
 * with. A map's services are the map adapter it is given, the page's own
 * providers, a theme source and device preferences written for the browser, a
 * file saver of its own, in-memory settings and address state (so the map
 * reads and writes nothing on the device and never touches the page's address)
 * and core's in-memory fakes for the ports the composed interface never calls.
 * A fake succeeds quietly, so the tests hold each of them unreachable: it
 * names them as stand-ins, and the interface offers nothing that would reach
 * one. Routing has none: the map has a routing provider only when the page
 * gave one.
 */
export function bundleDefaults(
  createMapAdapter: MapAdapterFactory,
): MapDefaults {
  return {
    // A stable id shared with the published bundles, which stamp it on their
    // class: it is not the name of a function.
    definition: "defineMapElement from @mapcairn/sdk/browser",
    waitsForServices: false,
    // A page of the bundle writes providers only, never a catalogue.
    offeredBy: () => ({}),
    // The clipboard and the address always stand in; the page's providers do
    // so only when it wrote none.
    standIns: (provided) =>
      new Set<keyof Services>([
        "clipboard",
        "url",
        ...PAGE_PROVIDERS_WITH_FAKES.filter(
          (port) => provided[port] === undefined,
        ),
      ]),
    buildServices: ({
      element,
      provided,
      basemaps,
      layers,
      languages,
      theme,
      language,
    }) => {
      const fileSaver = new BrowserFileSaver(element);
      const services: Services = {
        createMapAdapter,
        search: provided.search ?? new FakeSearchProvider(),
        ...(provided.suggestions === undefined
          ? {}
          : { suggestions: provided.suggestions }),
        location: provided.location ?? new FakeLocationProvider(),
        ...(provided.routing === undefined
          ? {}
          : { routing: provided.routing }),
        settings: new MemorySettingsStore({
          persistent: false,
          initial: { theme: theme ?? "system", language },
        }),
        clipboard: new FakeClipboard(),
        fileSaver,
        url: new MemoryUrlState(),
        theme: new BrowserThemeSource(element),
        messages: createMessageCatalogue(
          "en-GB",
          EN_GB_CATALOGUE,
          EN_GB_CATALOGUE,
        ),
        preferences: new BrowserDevicePreferences(),
        layers,
        ...(languages === undefined ? {} : { languages }),
        layerSource: provided.layerSource ?? new FakeLayerSource(),
        ...(provided.selection === undefined
          ? {}
          : { selection: provided.selection }),
        basemaps,
      };
      return {
        services,
        // The saver's addresses and timers, and what the theme source wrote.
        dispose: () => {
          fileSaver.dispose();
          element.removeAttribute(THEME_ATTRIBUTE_NAME);
        },
      };
    },
  };
}
