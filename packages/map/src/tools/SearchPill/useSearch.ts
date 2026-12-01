// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Bounds, SearchResult } from "@mapcairn/core";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLatestRef } from "../../hooks/useLatestRef";
import { useMessages, useSearchProvider } from "../../services/hooks";
import { useAnnounce } from "../../ui/LiveRegion";
import { createSearchSession, type SearchState } from "./searchSession";

export { MIN_SEARCH_LENGTH, type SearchState } from "./searchSession";

/** Options for {@link useSearch}. */
export interface UseSearchOptions {
  /**
   * Returns the box to favour results inside, usually the visible map. Called
   * once when each search starts, so the bias follows the map without the
   * caller recomputing it on every frame. Leave it out to send only the
   * query: a host that passes it sends that box to its geocoder with every
   * search, which can show where the person is, so its privacy text must say so.
   */
  readonly getBias?: () => Bounds | undefined;
  /**
   * Takes the result when a search finds exactly one place, so Enter goes
   * straight to it instead of opening a list of one. The box then shows the
   * place's label with nothing to choose, and the announcement says where the
   * map went, not how many results there were. It returns `false` to decline
   * (the person has moved on from the box, say), and the result then shows as
   * a list. Several results always become a list, and without this option a
   * single result does too.
   */
  readonly onPick?: (result: SearchResult) => boolean;
}

/** What {@link useSearch} returns. */
export interface UseSearch {
  /** The text in the search box. */
  readonly query: string;
  /** Where the search stands. */
  readonly state: SearchState;
  /**
   * Sets the text as the user typed it. Never searches: it cancels any search
   * in flight and returns to `idle`, so results for older text never sit
   * under new text.
   */
  readonly setQuery: (query: string) => void;
  /**
   * Searches for the current text, for Enter or the Search button. Answers a
   * coordinate pair itself, without the provider. Does
   * nothing when the trimmed text is shorter than `MIN_SEARCH_LENGTH`,
   * or when the text's own search is already loading or showing its outcome
   * (after a failure it searches again).
   */
  readonly submit: () => void;
  /**
   * Puts text in the box without searching: cancels anything in flight and
   * returns to `idle`. Used when the user picks a result, so the box shows
   * its label.
   */
  readonly settle: (query: string) => void;
  /** Empties the box and cancels everything. */
  readonly clear: () => void;
  /** Runs the current query again at once, for the Retry button. */
  readonly retry: () => void;
}

/**
 * Cancellable place search over the services' `SearchProvider`, run only
 * when the user submits. Text that is a coordinate pair, such as
 * `-26.2041, 28.0473`, `26°12'14.8"S 28°02'50.3"E`, a UTM reference such as
 * `31U 500000 5500000` or an MGRS reference such as `31U CT 12345 67890`,
 * is answered with one result for that place and never reaches the
 * provider, so it sends no request. Nothing is sent to the geocoder while
 * they type, as the OpenStreetMap Foundation's Nominatim policy forbids
 * client-side autocomplete; suggestions as they type come from a separate
 * provider (see `createSuggestionsSession`).
 *
 * A thin reader of the plain `createSearchSession` module, which owns the
 * `AbortController`, the requests, the state and the announcements: each
 * search aborts the one before it, an aborted request never changes state or
 * reaches the announcer, and the session is aborted on unmount. The provider
 * itself keeps to the service's rate limit.
 */
export function useSearch({
  getBias,
  onPick,
}: UseSearchOptions = {}): UseSearch {
  const providerRef = useLatestRef(useSearchProvider());
  const announceRef = useLatestRef(useAnnounce());
  const messagesRef = useLatestRef(useMessages());
  const getBiasRef = useLatestRef(getBias);
  const onPickRef = useLatestRef(onPick);
  const [session] = useState(() =>
    createSearchSession({
      provider: () => providerRef.current,
      announce: () => announceRef.current,
      messages: () => messagesRef.current,
      getBias: () => getBiasRef.current?.(),
      onPick: () => onPickRef.current,
    }),
  );
  const { query, state } = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );

  useEffect(() => session.dispose, [session]);

  return {
    query,
    state,
    setQuery: session.setQuery,
    submit: session.submit,
    settle: session.settle,
    clear: session.clear,
    retry: session.retry,
  };
}
