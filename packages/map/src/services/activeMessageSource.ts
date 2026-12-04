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
import { memoLast } from "../lit/memoLast";

/** The state of a language load, as the interface's Language field reads it. */
export interface LanguageLoad {
  /**
   * The tag whose messages could not be loaded, while the interface is still in
   * the language before it, or null when no load has failed.
   */
  readonly failed: string | null;
  /** Whether a load of {@link LanguageLoad.failed} is under way again. */
  readonly retrying: boolean;
  /** Loads the failed language again. It does nothing when none has failed. */
  readonly retry: () => void;
}

/**
 * The catalogue the ui speaks, given what a message store holds: the store's
 * while the host offers languages, and else the services' own, which no store
 * state replaces.
 */
export function activeMessages(
  { messages, languages }: Pick<Services, "messages" | "languages">,
  state: MessageStoreState,
): MessageCatalogue {
  return languages === undefined ? messages : state.messages;
}

/** The services a message store reads. */
type MessageServices = Pick<
  Services,
  "messages" | "languages" | "settings" | "preferences"
>;

/** What the interface reads of the language, for one state of the store. */
export interface ActiveMessagesView {
  /** The catalogue the interface speaks. */
  readonly messages: MessageCatalogue;
  /** The state of the load, or null for a host with no `Services.languages`. */
  readonly load: LanguageLoad | null;
}

/** The message store of one map and what the interface reads from it. */
export interface ActiveMessageSource {
  /** The store to read: the page's, or the one this made. */
  readonly store: MessageStore;
  /**
   * Hands the store these services. It does nothing for a store the page made,
   * which the page keeps up to date.
   */
  readonly sync: (services: MessageServices) => void;
  /**
   * The catalogue and the load for `state`. The same object, and the same
   * `load`, until what they hold changes, so a reader can compare them.
   */
  readonly read: (
    services: Pick<Services, "messages" | "languages">,
    state: MessageStoreState,
  ) => ActiveMessagesView;
}

function storeFor(
  services: MessageServices,
  pageStore: MessageStore | undefined,
): Pick<ActiveMessageSource, "store" | "sync"> {
  if (pageStore) {
    return { store: pageStore, sync: () => undefined };
  }
  const own: ConfigurableMessageStore = createMessageStore(services);
  return { store: own, sync: (next) => own.setServices(next) };
}

/**
 * Keeps the message store the interface of one map reads: the page's, or one
 * made from `services` and handed the services of each `sync`.
 */
export function createActiveMessageSource(
  services: MessageServices,
  pageStore?: MessageStore,
): ActiveMessageSource {
  const { store, sync } = storeFor(services, pageStore);
  const loadMemo = memoLast<LanguageLoad>();
  const viewMemo = memoLast<ActiveMessagesView>();

  return {
    store,
    sync,
    read(from, state) {
      const { failed, retrying } = state;
      const load = loadMemo([failed, retrying, store], () => ({
        failed,
        retrying,
        retry: store.retry,
      }));
      const messages = activeMessages(from, state);
      const hosted = from.languages !== undefined;
      return viewMemo([messages, hosted ? load : null], () => ({
        messages,
        load: hosted ? load : null,
      }));
    },
  };
}
