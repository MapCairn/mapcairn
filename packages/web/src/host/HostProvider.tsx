// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type ConfigurableMessageStore,
  createMessageStore,
  type MessageCatalogue,
  type MessageStore,
  type MessageStoreState,
  type Services,
} from "@mapcairn/core";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { ENGLISH } from "../i18n/hostLanguages";

/** What the host's pages share: the services and the message store built from them. */
interface Host {
  readonly services: Services;
  readonly store: MessageStore;
}

const HostContext = createContext<Host | null>(null);

/** What a page outside a {@link HostProvider} reads: English, with nothing to load. */
const ENGLISH_STATE: MessageStoreState = {
  messages: ENGLISH,
  failed: null,
  retrying: false,
};

/** The store such a page reads, which never changes. */
const ENGLISH_STORE: MessageStore = {
  getState: () => ENGLISH_STATE,
  getInitialState: () => ENGLISH_STATE,
  subscribe: () => () => undefined,
  retry: () => undefined,
};

/** Props for {@link HostProvider}. */
export interface HostProviderProps {
  /** Built once by the composition root. */
  readonly services: Services;
  /** The reference host's pages, which read the services and the language through the hooks below. */
  readonly children: ReactNode;
}

/**
 * Gives the reference host's own pages the services and the language in use,
 * without the SDK's React providers. It builds the one message store from
 * `core` for as long as it is mounted and hands it the services of each
 * render, so a language loads once however many parts read it.
 */
export function HostProvider({ services, children }: HostProviderProps) {
  const [store] = useState<ConfigurableMessageStore>(() =>
    createMessageStore(services),
  );
  const { messages, languages, settings, preferences } = services;
  useEffect(() => {
    store.setServices({ messages, languages, settings, preferences });
  }, [store, messages, languages, settings, preferences]);
  const host = useMemo(() => ({ services, store }), [services, store]);
  return <HostContext.Provider value={host}>{children}</HostContext.Provider>;
}

/**
 * The services the host built. Throws outside a {@link HostProvider}, because
 * a missing provider is a wiring bug, not a runtime condition.
 */
export function useHostServices(): Services {
  const host = useContext(HostContext);
  if (host === null) {
    throw new Error("useHostServices must be used inside a HostProvider.");
  }
  return host.services;
}

/**
 * The message store the host's pages read, which the map element reads too, so
 * one language is in use across the page. Throws outside a {@link HostProvider}.
 */
export function useHostMessageStore(): MessageStore {
  const host = useContext(HostContext);
  if (host === null) {
    throw new Error("useHostMessageStore must be used inside a HostProvider.");
  }
  return host.store;
}

/**
 * The store's state. A server render and the hydration of it read the store's
 * initial state, so they match even for a store that has since loaded another
 * language.
 */
function useStoreState(store: MessageStore): MessageStoreState {
  return useSyncExternalStore(
    store.subscribe,
    store.getState,
    store.getInitialState,
  );
}

/**
 * The catalogue the page speaks: the language the person's setting, or else
 * the browser's languages, resolve to, kept as the previous one while another
 * loads. Outside a {@link HostProvider} it is English, so a page can be drawn
 * on its own.
 */
export function useHostMessages(): MessageCatalogue {
  const host = useContext(HostContext);
  return useStoreState(host?.store ?? ENGLISH_STORE).messages;
}

/** The state of the language load, as {@link useHostLanguageLoad} gives it. */
export interface HostLanguageLoad {
  /** The tag whose messages could not be loaded, while the page is still in the language before it, or null. */
  readonly failed: string | null;
  /** Loads the failed language again. It does nothing when none has failed. */
  readonly retry: () => void;
}

/**
 * Whether the language the person chose failed to load, and a way to try
 * again, or `undefined` outside a {@link HostProvider} and when the host
 * offers no languages.
 */
export function useHostLanguageLoad(): HostLanguageLoad | undefined {
  const host = useContext(HostContext);
  const { failed } = useStoreState(host?.store ?? ENGLISH_STORE);
  if (host === null || host.services.languages === undefined) {
    return undefined;
  }
  return { failed, retry: host.store.retry };
}
