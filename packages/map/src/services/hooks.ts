// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  BUILT_IN_BASEMAP_CATALOGUE,
  type ClipboardPort,
  type DevicePreferencesValue,
  type LanguageCatalogue,
  type MapAdapterFactory,
  type MessageCatalogue,
  type RoutingProvider,
  type SearchProvider,
  type Settings,
  type SuggestionProvider,
} from "@mapcairn/core";
import { useCallback, useContext, useSyncExternalStore } from "react";
import type { LanguageLoad } from "./activeMessageSource";
import { ActiveMessagesContext, LanguageLoadContext } from "./activeMessages";
import { useServices } from "./ServicesProvider";

/** The map adapter factory, used by the map host to pick an engine for a basemap. */
export function useMapAdapterFactory(): MapAdapterFactory {
  return useServices().createMapAdapter;
}

/** The place search provider. Cancellation lives in the search session (`createSearchSession`), not here. */
export function useSearchProvider(): SearchProvider {
  return useServices().search;
}

/**
 * The suggestion provider, or `undefined` when the host supplies none. The
 * search pill suggests places as the person types only when it exists, so a
 * host without one keeps submit-only search. Nothing is requested until the
 * person has typed.
 */
export function useSuggestionProvider(): SuggestionProvider | undefined {
  return useServices().suggestions;
}

/**
 * The routing provider, or `undefined` when the host supplies none. The
 * Directions tool needs it, so a host without one gets no such tool. Nothing
 * is requested until a user action asks for a route or area.
 */
export function useRoutingProvider(): RoutingProvider | undefined {
  return useServices().routing;
}

/** The clipboard port. */
export function useClipboard(): ClipboardPort {
  return useServices().clipboard;
}

/**
 * The active message catalogue, for `t`/`plural`/`list` calls that look up
 * copy by key instead of writing it inline. With `Services.languages` it is
 * the language the person's setting, or else the browser's languages, resolve
 * to; the catalogue changes when either does, and keeps the previous one while
 * a lazily loaded language is still arriving. Without it, it is always
 * `Services.messages`.
 */
export function useMessages(): MessageCatalogue {
  const services = useServices();
  return useContext(ActiveMessagesContext) ?? services.messages;
}

/**
 * The languages the host offers, or `undefined` when it offers none to choose
 * between. The Settings panel shows its language switcher only when there is
 * more than one.
 */
export function useLanguages(): LanguageCatalogue | undefined {
  return useServices().languages;
}

/**
 * Whether the messages for the language the person chose have failed to load,
 * and a way to try again, or `undefined` when the host offers no languages. The
 * interface stays in the language it was in until a load succeeds, so a status
 * built from this reads in that language. {@link LanguageLoad.retry} also works
 * when the setting has not changed, which a failed load otherwise waits for.
 */
export function useLanguageLoad(): LanguageLoad | undefined {
  return useContext(LanguageLoadContext) ?? undefined;
}

/** Device and accessibility preferences (reduced motion, fine pointer, languages, online), updating live. */
export function usePreferences(): DevicePreferencesValue {
  const { preferences } = useServices();
  const subscribe = useCallback(
    (listener: () => void) => preferences.subscribe(listener),
    [preferences],
  );
  const getSnapshot = useCallback(() => preferences.get(), [preferences]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * The basemaps on offer: the host's catalogue, or the built-in basemaps when
 * it supplies none.
 */
export function useBasemaps(): BasemapCatalogue {
  return useServices().basemaps ?? BUILT_IN_BASEMAP_CATALOGUE;
}

/** What {@link useSettings} returns. */
export interface UseSettings {
  /** The current settings. */
  readonly settings: Settings;
  /** Merges a patch into the stored settings. */
  readonly update: (patch: Partial<Settings>) => void;
  /** False when storage is blocked, so changes will not be remembered. */
  readonly persistent: boolean;
}

/** Subscribes to the settings store. Re-renders only when a setting changes. */
export function useSettings(): UseSettings {
  const { settings: store } = useServices();
  const subscribe = useCallback(
    (listener: () => void) => store.subscribe(listener),
    [store],
  );
  const getSnapshot = useCallback(() => store.get(), [store]);
  const settings = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const update = useCallback(
    (patch: Partial<Settings>) => {
      store.set(patch);
    },
    [store],
  );
  return { settings, update, persistent: store.persistent };
}
