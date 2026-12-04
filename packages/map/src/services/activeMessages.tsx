// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  MessageCatalogue,
  MessageStore,
  MessageStoreState,
  Services,
} from "@mapcairn/core";
import {
  createContext,
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import {
  createActiveMessageSource,
  type LanguageLoad,
} from "./activeMessageSource";

/** The active catalogue, or null outside {@link ActiveMessagesProvider}. */
export const ActiveMessagesContext = createContext<MessageCatalogue | null>(
  null,
);

/**
 * The state of the language load, or null outside {@link ActiveMessagesProvider}
 * and for a host with no `Services.languages`.
 */
export const LanguageLoadContext = createContext<LanguageLoad | null>(null);

/**
 * Reads a message store. A server render and the hydration of it read the
 * store's initial state, so they match even for a store that has since loaded
 * another language.
 */
export function useMessageStoreState(store: MessageStore): MessageStoreState {
  return useSyncExternalStore(
    store.subscribe,
    store.getState,
    store.getInitialState,
  );
}

/**
 * Keeps the catalogue the ui speaks, in one place for the whole tree, so a
 * language loads once however many components read it. It reads `core`'s
 * message store (see `createMessageStore`), which it makes from the services
 * and keeps for as long as it is mounted, handing it the services of each
 * render ({@link createActiveMessageSource}).
 *
 * @remarks Without `Services.languages` the catalogue is `Services.messages`,
 *   always, and `LanguageLoadContext` is null. With it, `LanguageLoadContext`
 *   says which language failed and offers a retry that asks for it again
 *   whatever the setting is. {@link ServicesProvider} mounts it.
 */
export function ActiveMessagesProvider({
  services,
  store: pageStore,
  children,
}: {
  readonly services: Services;
  /**
   * The store the page made and keeps up to date, which is read in place of one
   * of the provider's own and is not handed these services. Another store
   * given later is read from then on.
   */
  readonly store?: MessageStore;
  readonly children: ReactNode;
}) {
  const { messages, languages, settings, preferences } = services;
  const [held, setHeld] = useState(() => ({
    pageStore,
    source: createActiveMessageSource(services, pageStore),
  }));
  let { source } = held;
  if (held.pageStore !== pageStore) {
    source = createActiveMessageSource(services, pageStore);
    setHeld({ pageStore, source });
  }
  useEffect(() => {
    source.sync({ messages, languages, settings, preferences });
  }, [source, messages, languages, settings, preferences]);
  const state = useMessageStoreState(source.store);
  const view = source.read(services, state);

  return (
    <ActiveMessagesContext.Provider value={view.messages}>
      <LanguageLoadContext.Provider value={view.load}>
        {children}
      </LanguageLoadContext.Provider>
    </ActiveMessagesContext.Provider>
  );
}
