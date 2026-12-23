// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The browser services of the map: `createBrowserServices`, which fills every
 * port a browser can fill, and the layer source on its own, for a host that
 * sets its options. An entry point of its own, so a host that brings its own
 * services loads none of it, and nothing in the interface imports it.
 */
export {
  type BrowserServicesOptions,
  createBrowserServices,
} from "./createBrowserServices";
export {
  DEFAULT_MAX_RESPONSE_BYTES,
  FetchLayerSource,
  type FetchLayerSourceOptions,
  MAX_IDENTIFY_RESPONSE_BYTES,
} from "./layers/FetchLayerSource";
export {
  BrowserDevicePreferences,
  type BrowserDevicePreferencesOptions,
  type NetworkEventTarget,
} from "./preferences/BrowserDevicePreferences";
export {
  LocalStorageSettingsStore,
  type LocalStorageSettingsStoreOptions,
  type StorageEventTarget,
} from "./settings/LocalStorageSettingsStore";
export { defaultFetch, isAbortError, throwIfAborted } from "./shared/fetch";
export type {
  MediaQueryLike,
  MediaQueryWindow,
} from "./shared/mediaQuery";
export {
  bodyFailureMessage,
  bodyFailureReason,
  ResponseBodyError,
  type ResponseBodyFailure,
  readJsonWithin,
} from "./shared/readJson";
export { withRequestHook } from "./shared/requestHook";
