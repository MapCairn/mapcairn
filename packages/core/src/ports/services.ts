// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { BasemapCatalog } from "../basemaps/basemaps";
import type { LanguageCatalog } from "../messages/languageCatalog";
import type { ClipboardWriter } from "./clipboard";
import type { FeatureQuery } from "./featureQuery";
import type { FileOpener, FileSaver } from "./files";
import type { LayerCatalog, LayerSource } from "./layers";
import type { LocationProvider } from "./location";
import type { MapAdapterFactory } from "./map";
import type { MessageCatalog } from "./messages";
import type { DevicePreferences } from "./preferences";
import type { RoutingProvider } from "./routing";
import type { SearchProvider } from "./search";
import type { FeatureSelection } from "./selection";
import type { SettingsStore } from "./settings";
import type { SuggestionProvider } from "./suggestions";
import type { ThemeSource } from "./theme";
import type { UrlState } from "./url";

/**
 * Everything the ui may use from outside itself. The composition root builds
 * one of these from real adapters (or fakes, in tests) and provides it to the
 * ui. The ui never imports an adapter, and reaches a browser service only
 * through a port.
 */
export interface Services {
  /**
   * Makes the map adapter the map view mounts, such as one from
   * `createMapLibreMapAdapter`.
   */
  readonly createMapAdapter: MapAdapterFactory;
  /**
   * Finds places by name. Optional: a host that supplies none gets no search
   * box and no address lookup, and the ui must not require it. What is typed
   * is sent to the provider, so the host's privacy text must say so.
   */
  readonly search?: SearchProvider;
  /**
   * Suggests places while the person types. Optional: a host that supplies
   * none gets no suggestions and keeps submit-only search, and the ui must not
   * require it. Everything typed is sent to the provider, so the host's
   * privacy text must say so.
   */
  readonly suggestions?: SuggestionProvider;
  /** Finds the device's position. */
  readonly location: LocationProvider;
  /** Remembers settings between visits. */
  readonly settings: SettingsStore;
  /** Copies text, such as a link. */
  readonly clipboard: ClipboardWriter;
  /** Offers a file the ui built, such as exported shapes, as a download. */
  readonly fileSaver: FileSaver;
  /**
   * Asks the person for a file, such as shapes to import, and reads it in the
   * browser. Optional: a host that supplies none gets no import, and the ui
   * must not require it.
   */
  readonly fileOpener?: FileOpener;
  /** Reads and writes the shareable state in the address. */
  readonly url: UrlState;
  /** Reads the system color scheme and applies the theme shown. */
  readonly theme: ThemeSource;
  /** Formats every piece of user-facing text for the active language. */
  readonly messages: MessageCatalog;
  /** Reports the device's preferences, such as reduced motion. */
  readonly preferences: DevicePreferences;
  /**
   * The data layers on offer, and whether they have loaded. A host with fixed
   * layers supplies a static catalog, one that loads them supplies a
   * runtime catalog, and one with none supplies `emptyLayerCatalog`.
   */
  readonly layers: LayerCatalog;
  /** Loads any feed layer's features and details, reading everything from its definition. */
  readonly layerSource: LayerSource;
  /**
   * Finds routes and travel-time areas. Optional: MapCairn ships no provider, so
   * a host that supplies none gets no routing, and the ui must not require it.
   */
  readonly routing?: RoutingProvider;
  /**
   * The basemaps the host offers, with their default. Optional: without it
   * the ui offers the built-in basemaps. A host adds a provider whose terms
   * it, and not the SDK, accepts by building a catalog that includes it.
   */
  readonly basemaps?: BasemapCatalog;
  /**
   * The languages the host offers, with the default and a loader for each.
   * Optional: without it the ui speaks only `messages`, follows no language
   * setting and shows no language switcher. The reference host offers one
   * language until it ships a translation.
   */
  readonly languages?: LanguageCatalog;
  /**
   * The set of features the person has selected, kept wherever the host
   * likes. Optional: a host that supplies none offers no selection, and the
   * ui must not require it. The reference host's `createServices()` builds
   * none, so the host that wants selection supplies a store, such as one
   * from `createMemoryFeatureSelection`.
   */
  readonly selection?: FeatureSelection;
  /**
   * Finds the features inside a drawn shape, for the host that offers
   * selection by shape. Optional: a host that supplies none offers no such
   * action, and the ui must not require it. The reference host's
   * `createServices()` builds none.
   *
   * Beta with {@link FeatureQuery}.
   *
   * @beta
   */
  readonly featureQuery?: FeatureQuery;
}
