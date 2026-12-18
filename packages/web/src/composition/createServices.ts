// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createMapLibreMapAdapter } from "@mapcairn/adapter-maplibre";
import type { MapAdapter, Services } from "@mapcairn/core";
import { BrowserClipboard } from "../adapters/clipboard/BrowserClipboard";
import { BrowserFileOpener } from "../adapters/files/BrowserFileOpener";
import { BrowserFileSaver } from "../adapters/files/BrowserFileSaver";
import { FetchLayerSource } from "../adapters/layers/FetchLayerSource";
import { BrowserLocationProvider } from "../adapters/location/BrowserLocationProvider";
import { loadWorkerUrl } from "../adapters/maplibre/workerUrl";
import { BrowserDevicePreferences } from "../adapters/preferences/BrowserDevicePreferences";
import { ValhallaRoutingProvider } from "../adapters/routing/ValhallaRoutingProvider";
import { NominatimSearchProvider } from "../adapters/search/NominatimSearchProvider";
import { PhotonSuggestionProvider } from "../adapters/search/PhotonSuggestionProvider";
import { LocalStorageSettingsStore } from "../adapters/settings/LocalStorageSettingsStore";
import { BrowserThemeSource } from "../adapters/theme/BrowserThemeSource";
import { BrowserUrlState } from "../adapters/url/BrowserUrlState";
import { HOST_BASEMAP_CATALOGUE } from "../basemaps/hostBasemaps";
import { ENGLISH, HOST_LANGUAGE_CATALOGUE } from "../i18n/hostLanguages";
import { createHostLayerCatalogue } from "../layers";
import { readTestOverrides } from "./testSeam";

/** Options for {@link createServices}. */
export interface CreateServicesOptions {
  /**
   * Services to use instead of the real ones. Entries that are `undefined`
   * are ignored. These win over everything, including the browser test seam.
   */
  readonly overrides?: Partial<Services>;
}

function definedEntries(
  overrides: Partial<Services> | undefined,
): Partial<Services> {
  return Object.fromEntries(
    Object.entries(overrides ?? {}).filter(([, value]) => value !== undefined),
  ) as Partial<Services>;
}

/**
 * The tile placeholders the map adapter fills, which the layer catalogue is
 * checked against. The catalogue exists before the first map mounts, so one
 * adapter is built to ask and let go.
 */
function tilePlaceholders(
  createMapAdapter: () => MapAdapter,
): readonly string[] {
  const adapter = createMapAdapter();
  const { urlPlaceholders } = adapter;
  adapter.destroy();
  return urlPlaceholders;
}

/**
 * The one composition root. Builds every real adapter and returns them as a
 * {@link Services}; nothing else in the app constructs an adapter.
 *
 * @remarks Returns a fresh object on every call and keeps no module-level
 *   state, so each page and each test gets its own services. Only the pages'
 *   browser entries call it; the adapters read their browser API through
 *   guarded getters, so a test with no window can build them too.
 *
 *   In builds whose Vite mode is not `production` (development, tests, the
 *   `e2e` mode), the result is merged with the services a browser test puts
 *   on the window (see `testSeam.ts`; the property name is kept out of this
 *   file because the server bundle keeps comments and the seam check searches
 *   for it), so a Playwright `addInitScript` can script geolocation, search, the
 *   clipboard, storage, the system theme, the basemap catalogue and a layer
 *   catalogue that loads (from plain data, as a real runtime catalogue). In a
 *   production build the mode
 *   is a constant, the branch is removed, and so is `testSeam.ts`;
 *   `scripts/verifyNoTestSeam.mjs` proves it from the build output.
 *   Precedence, lowest first: real adapters, the test seam, `options.overrides`.
 */
export function createServices(options: CreateServicesOptions = {}): Services {
  // The adapter loads MapLibre lazily, so building one costs nothing
  // until it mounts.
  const createMapAdapter = () => createMapLibreMapAdapter({ loadWorkerUrl });
  const urlPlaceholders = tilePlaceholders(createMapAdapter);
  const real: Services = {
    createMapAdapter,
    search: new NominatimSearchProvider(),
    suggestions: new PhotonSuggestionProvider(),
    location: new BrowserLocationProvider(),
    settings: new LocalStorageSettingsStore(),
    clipboard: new BrowserClipboard(),
    fileSaver: new BrowserFileSaver(),
    fileOpener: new BrowserFileOpener(),
    url: new BrowserUrlState(),
    theme: new BrowserThemeSource(),
    // The server renders the default language, and the browser's first render
    // matches it; the message store (`createMessageStore`) then swaps in the
    // language the person's setting or browser resolves to, through `languages`.
    messages: ENGLISH,
    preferences: new BrowserDevicePreferences(),
    layers: createHostLayerCatalogue(urlPlaceholders),
    layerSource: new FetchLayerSource(),
    routing: new ValhallaRoutingProvider(),
    // A subset of the SDK's built-in basemaps, not the whole list.
    basemaps: HOST_BASEMAP_CATALOGUE,
    languages: HOST_LANGUAGE_CATALOGUE,
  };
  const seam =
    import.meta.env.MODE !== "production"
      ? readTestOverrides(urlPlaceholders)
      : undefined;
  const services: Services = {
    ...real,
    ...seam,
    ...definedEntries(options.overrides),
  };
  return services;
}
