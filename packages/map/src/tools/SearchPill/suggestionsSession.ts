// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceNoSuggestions,
  announceSuggestions,
  announceSuggestionsUnavailable,
  isCoordinateText,
  type MessageCatalog,
  PortAbortError,
  SearchError,
  type SearchResult,
  type SuggestionProvider,
} from "@mapcairn/core";
import {
  createAbortable,
  createSessionStore,
} from "../../session/sessionPlumbing";
import type { Announce } from "../../ui/LiveRegion";
import { dedupeSuggestions } from "./dedupeSuggestions";

/** How long the text must stay unchanged before suggestions are asked for. */
export const SUGGEST_DEBOUNCE_MS = 275;

/** The fewest characters (after trimming) that suggestions are asked for. */
export const MIN_SUGGEST_LENGTH = 3;

/** How many requests in a row may fail before suggestions pause. */
export const SUGGEST_FAILURE_LIMIT = 3;

/** How long suggestions stay paused after repeated failures, in milliseconds. */
export const SUGGEST_COOLDOWN_MS = 60_000;

/**
 * A run of three letters that makes text look like a place name. Text with
 * none (digits, signs, a degree mark and short letters such as N or S) is
 * skipped. A coordinate can carry longer words ("south", "degrees") and a
 * grid reference carries letters, so `isCoordinateText` rules those out too.
 */
const WORD = /\p{L}{3,}/u;

const NONE: readonly SearchResult[] = [];
const EMPTY: SuggestionsSnapshot = { suggestions: NONE };

/** What a suggestions session holds. Replaced, never changed, so a change can be seen by identity. */
export interface SuggestionsSnapshot {
  /** The suggestions for the latest text that has settled, or none. */
  readonly suggestions: readonly SearchResult[];
}

/**
 * What a suggestions session reads each time it needs it, so a caller can hand
 * over the latest value (a catalog, an announcer) without rebuilding the
 * session.
 */
export interface SuggestionsSessionInputs {
  /** Speaks a message through the app-wide announcer. */
  readonly announce: () => Announce;
  /** The catalog that tells coordinate text from a place name. */
  readonly messages: () => MessageCatalog;
}

/** What to suggest for. Passed to {@link SuggestionsSession.update}. */
export interface SuggestionsRequest {
  /** The text in the box; the session trims it. */
  readonly query: string;
  /**
   * Whether to ask at all. A caller switches it off once a suggestion is
   * picked, so the box showing its label does not suggest again.
   */
  readonly enabled: boolean;
  /**
   * The provider to ask, or `undefined` for a host that has none. It is part
   * of the request, not a getter, because a different provider starts the
   * wait again.
   */
  readonly provider: SuggestionProvider | undefined;
}

/** Suggestions that can be observed as the text, the switch and the provider change. */
export interface SuggestionsSession {
  /** The current snapshot; the same object until the suggestions change. */
  readonly getSnapshot: () => SuggestionsSnapshot;
  /** Calls `listener` after each change. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /**
   * Says what to suggest for. A change of trimmed text, of the switch or of
   * the provider cancels the request before it and starts the wait again; the
   * same request made twice, or one that differs only in the spaces around the
   * text, changes nothing. A request that cannot be asked for clears the
   * suggestions at once.
   */
  readonly update: (request: SuggestionsRequest) => void;
  /**
   * Cancels the wait and the request in flight without changing the snapshot.
   * The session stays usable: the next `update` starts afresh.
   */
  readonly dispose: () => void;
}

interface Key {
  readonly text: string;
  readonly enabled: boolean;
  readonly provider: SuggestionProvider | undefined;
}

/**
 * Suggestions for text as it is typed, over a `SuggestionProvider`.
 *
 * A request starts only when all of these hold: the provider exists and the
 * request is enabled; the trimmed text has been unchanged for
 * {@link SUGGEST_DEBOUNCE_MS}; it is at least {@link MIN_SUGGEST_LENGTH}
 * characters and has a word in it; and it is not a coordinate (see
 * `isCoordinateText`): a pair, or a UTM or MGRS reference, finished or still
 * being typed. Text shaped like a grid reference under way, such as
 * "11SPA72", pauses suggestions, and so does place text made only of
 * coordinate words and figures, such as "5 North".
 *
 * Each change of request aborts the one before it, so an answer for older text
 * never arrives after a newer one: an aborted request never changes the
 * snapshot, counts as a failure or announces anything, even from a provider
 * that ignores its signal.
 *
 * A place the provider lists twice (a town and its boundary) shows once, as
 * `dedupeSuggestions` decides, and the count announced is of what shows.
 *
 * When the provider fails the person is not interrupted: no suggestions show.
 * After {@link SUGGEST_FAILURE_LIMIT} failures in a row, or one `rate-limited`
 * answer, it stops asking for {@link SUGGEST_COOLDOWN_MS} and announces once
 * that suggestions are unavailable and Enter still works. It announces again
 * only after a request has worked in between. Counts go out politely.
 *
 * Nothing here reads the DOM, and nothing runs at import.
 */
export function createSuggestionsSession(
  inputs: SuggestionsSessionInputs,
): SuggestionsSession {
  const store = createSessionStore(EMPTY);
  const inFlight = createAbortable();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let current: Key | null = null;
  let failures = 0;
  let pausedUntil = 0;
  let toldUnavailable = false;

  function show(suggestions: readonly SearchResult[]): void {
    if (suggestions !== store.getSnapshot().suggestions) {
      store.show({ suggestions });
    }
  }

  function cancel(): void {
    clearTimeout(timer);
    timer = undefined;
    inFlight.abort();
  }

  function polite(message: Parameters<Announce>[0]): void {
    inputs.announce()(message, { priority: "polite" });
  }

  function fail(error: unknown): void {
    failures += 1;
    show(NONE);
    const slowDown =
      error instanceof SearchError && error.kind === "rate-limited";
    if (!slowDown && failures < SUGGEST_FAILURE_LIMIT) {
      return;
    }
    pausedUntil = performance.now() + SUGGEST_COOLDOWN_MS;
    if (!toldUnavailable) {
      toldUnavailable = true;
      polite(announceSuggestionsUnavailable());
    }
  }

  async function request(
    provider: SuggestionProvider,
    text: string,
    own: AbortController,
  ): Promise<void> {
    if (performance.now() < pausedUntil) {
      show(NONE);
      return;
    }
    try {
      const results = dedupeSuggestions(
        await provider.suggest(text, { signal: own.signal }),
      );
      if (own.signal.aborted) {
        return;
      }
      failures = 0;
      toldUnavailable = false;
      show(results);
      polite(
        results.length === 0
          ? announceNoSuggestions()
          : announceSuggestions(results.length),
      );
    } catch (error) {
      if (own.signal.aborted || error instanceof PortAbortError) {
        return;
      }
      fail(error);
    }
  }

  function askable(text: string): boolean {
    return (
      text.length >= MIN_SUGGEST_LENGTH &&
      WORD.test(text) &&
      !isCoordinateText(text, inputs.messages())
    );
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    update({ query, enabled, provider }) {
      const text = query.trim();
      if (
        current !== null &&
        current.text === text &&
        current.enabled === enabled &&
        current.provider === provider
      ) {
        return;
      }
      current = { text, enabled, provider };
      cancel();
      if (provider === undefined || !enabled || !askable(text)) {
        show(NONE);
        return;
      }
      const own = inFlight.next();
      timer = setTimeout(() => {
        timer = undefined;
        void request(provider, text, own);
      }, SUGGEST_DEBOUNCE_MS);
    },
    dispose() {
      current = null;
      cancel();
    },
  };
}
