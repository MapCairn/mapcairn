// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  emptyLayerCatalogue,
  type Services,
} from "@mapcairn/core";
import { BrowserClipboard } from "./clipboard/BrowserClipboard";
import { BrowserFileOpener } from "./files/BrowserFileOpener";
import { BrowserFileSaver } from "./files/BrowserFileSaver";
import { FetchLayerSource } from "./layers/FetchLayerSource";
import { BrowserLocationProvider } from "./location/BrowserLocationProvider";
import { BrowserDevicePreferences } from "./preferences/BrowserDevicePreferences";
import { LocalStorageSettingsStore } from "./settings/LocalStorageSettingsStore";
import { BrowserThemeSource } from "./theme/BrowserThemeSource";
import { BrowserUrlState } from "./url/BrowserUrlState";

/**
 * What {@link createBrowserServices} takes: the map adapter, and any service
 * the host brings in place of the browser's. A member that is `undefined` is
 * ignored.
 */
export type BrowserServicesOptions = Pick<Services, "createMapAdapter"> & {
  readonly [Port in Exclude<keyof Services, "createMapAdapter">]?:
    | Services[Port]
    | undefined;
};

function withoutUndefined(options: BrowserServicesOptions): Partial<Services> {
  return Object.fromEntries(
    Object.entries(options).filter(([, service]) => service !== undefined),
  );
}

/**
 * Builds the {@link Services} for a map in a browser: the device's position,
 * the clipboard, the page address, settings kept between visits, the system
 * theme, the device's preferences, saving and opening files, and the source
 * that fetches feed layers. The text is English and there are no layers until
 * the host passes its own.
 *
 * @remarks There is no search, suggestion or routing service, because each
 *   sends what a person types or where they go to somebody's server, and whose
 *   is the host's decision. The interface offers no search or directions until
 *   the host passes a provider.
 *
 *   Two of the services write outside the map. Settings, and the last view
 *   the person moved to, are kept in
 *   `localStorage` under keys that start with `mapcairn:`, and the view, the
 *   layers and the shapes in a link are written to the page address after the
 *   `#`, with `history.replaceState`. A page that keeps nothing on the device,
 *   or whose router uses the `#`, passes its own `settings` or `url`. So does a
 *   page with more than one map, because there is one address to write: give
 *   every map but one a `MemoryUrlState`.
 *
 *   Each call builds new services and keeps nothing between calls. Building
 *   them asks nothing of the person and requests nothing.
 */
export function createBrowserServices(
  options: BrowserServicesOptions,
): Services {
  return {
    createMapAdapter: options.createMapAdapter,
    location: new BrowserLocationProvider(),
    settings: new LocalStorageSettingsStore(),
    clipboard: new BrowserClipboard(),
    fileSaver: new BrowserFileSaver(),
    fileOpener: new BrowserFileOpener(),
    url: new BrowserUrlState(),
    theme: new BrowserThemeSource(),
    messages: createMessageCatalogue("en-GB", EN_GB_CATALOGUE),
    preferences: new BrowserDevicePreferences(),
    layers: emptyLayerCatalogue,
    layerSource: new FetchLayerSource(),
    ...withoutUndefined(options),
  };
}
