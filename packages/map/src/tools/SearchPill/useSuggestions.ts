// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { SearchResult } from "@mapcairn/core";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLatestRef } from "../../hooks/useLatestRef";
import { useMessages, useSuggestionProvider } from "../../services/hooks";
import { useAnnounce } from "../../ui/LiveRegion";
import { createSuggestionsSession } from "./suggestionsSession";

export {
  MIN_SUGGEST_LENGTH,
  SUGGEST_COOLDOWN_MS,
  SUGGEST_DEBOUNCE_MS,
  SUGGEST_FAILURE_LIMIT,
} from "./suggestionsSession";

/**
 * Suggests places for text as it is typed, over the services' optional
 * `SuggestionProvider`. Returns the suggestions for the latest text that has
 * settled, or none.
 *
 * A thin reader of the plain `createSuggestionsSession` module, which owns the
 * debounce, the request and its abort, the failure pause and the
 * announcements. A request starts only when the trimmed text has been
 * unchanged for `SUGGEST_DEBOUNCE_MS`, is at least `MIN_SUGGEST_LENGTH`
 * characters with a word in it, and is not a coordinate (see
 * `isCoordinateText`): a pair, or a UTM or MGRS reference, finished or still
 * being typed. So a coordinate typed character by character is never sent; the
 * search itself answers a whole one without a service.
 *
 * Each change of text aborts the request before it, so an answer for older
 * text never arrives after a newer one, and the session is aborted on unmount.
 * Nothing is asked while `enabled` is false, which a caller uses after the
 * person has picked a suggestion so the box showing its label does not suggest
 * again.
 *
 * When the service fails the person is not interrupted: no suggestions show,
 * and Enter still searches. After `SUGGEST_FAILURE_LIMIT` failures in a row, or
 * one `rate-limited` answer, it stops asking for `SUGGEST_COOLDOWN_MS` and
 * announces once that suggestions are unavailable and Enter still works. A host
 * without a provider gets no suggestions and no announcements.
 *
 * Counts go out through the app-wide announcer, politely.
 */
export function useSuggestions(
  query: string,
  enabled: boolean,
): readonly SearchResult[] {
  const provider = useSuggestionProvider();
  const announceRef = useLatestRef(useAnnounce());
  const messagesRef = useLatestRef(useMessages());
  const [session] = useState(() =>
    createSuggestionsSession({
      announce: () => announceRef.current,
      messages: () => messagesRef.current,
    }),
  );
  const { suggestions } = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );

  useEffect(() => {
    session.update({ query, enabled, provider });
  }, [session, query, enabled, provider]);

  useEffect(() => session.dispose, [session]);

  return suggestions;
}
