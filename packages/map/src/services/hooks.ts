// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  BUILT_IN_BASEMAP_CATALOGUE,
  type ClipboardPort,
  type DevicePreferencesValue,
  formatMessage,
  type LanguageCatalogue,
  type MapAdapterFactory,
  type Message,
  type MessageCatalogue,
  type ResolvedTheme,
  type RoutingProvider,
  resolveTheme,
  type SearchProvider,
  type Settings,
  type SuggestionProvider,
  type ThemeChoice,
} from "@mapcairn/core";
import {
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";
import {
  ActiveMessagesContext,
  type LanguageLoad,
  LanguageLoadContext,
} from "./activeMessages";
import { ENGLISH_MESSAGES } from "./englishMessages";
import { useOptionalServices, useServices } from "./ServicesProvider";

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
 * As {@link useMessages}, but without a {@link ServicesProvider} above it the
 * SDK's English catalogue, so a piece a consumer may render on its own (the
 * skip link, a status message) keeps working. Inside a provider it is the
 * active catalogue.
 */
export function useOptionalMessages(): MessageCatalogue {
  const services = useOptionalServices();
  const active = useContext(ActiveMessagesContext);
  return active ?? services?.messages ?? ENGLISH_MESSAGES;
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

/**
 * Formats a core `Message` (a key and its parameters) with the active
 * catalogue, for text a component shows or hands on as a string. The function
 * is stable while the catalogue is.
 */
export function useFormatMessage(): (message: Message) => string {
  const messages = useMessages();
  return useCallback(
    (message: Message) => formatMessage(messages, message),
    [messages],
  );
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

/** What {@link useTheme} returns. */
export interface UseTheme {
  /** What the user chose: system, light or dark. */
  readonly choice: ThemeChoice;
  /** What is actually shown. */
  readonly resolved: ResolvedTheme;
  /** Stores the person's choice of system, light or dark. It takes effect at once. */
  readonly setChoice: (choice: ThemeChoice) => void;
}

/**
 * Combines the stored theme choice with the system preference, follows system
 * changes live without a reload, and reflects the result onto the document
 * through the theme source.
 */
export function useTheme(): UseTheme {
  const source = useServices().theme;
  const { settings, update } = useSettings();
  const subscribeSystem = useCallback(
    (listener: () => void) => source.subscribe(listener),
    [source],
  );
  const getSystem = useCallback(() => source.getSystemTheme(), [source]);
  const system = useSyncExternalStore(subscribeSystem, getSystem, getSystem);
  const resolved = resolveTheme(settings.theme, system);

  useEffect(() => {
    source.apply(resolved);
  }, [source, resolved]);

  const setChoice = useCallback(
    (choice: ThemeChoice) => {
      update({ theme: choice });
    },
    [update],
  );

  return { choice: settings.theme, resolved, setChoice };
}
