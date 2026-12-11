// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceCoordinateResult,
  announceNoResults,
  announceSearchError,
  announceSearchPicked,
  announceSearchResults,
  type Bounds,
  coordinateSearchResult,
  type Message,
  type MessageCatalogue,
  PortAbortError,
  SearchError,
  type SearchErrorKind,
  type SearchFailure,
  type SearchProvider,
  type SearchResult,
} from "@mapcairn/core";
import {
  createAbortable,
  createSessionStore,
} from "../../session/sessionPlumbing";
import type { Announce } from "../../ui/LiveRegion";

/**
 * The fewest characters (after trimming) that a submitted search needs.
 *
 * @internal
 */
export const MIN_SEARCH_LENGTH = 2;

/** Where a search stands. Exactly one of these is true at a time. */
export type SearchState =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "results"; readonly results: readonly SearchResult[] }
  | { readonly status: "empty" }
  | { readonly status: "error"; readonly kind: SearchFailure };

const NEVER_OFFLINE = () => false;

const KNOWN_KINDS: ReadonlySet<string> = new Set<SearchErrorKind>([
  "network",
  "unauthorised",
  "rate-limited",
  "server",
  "invalid",
]);

/**
 * What a failed search shows: `offline` when no answer came and the device
 * says it is offline, the error's kind otherwise, `network` for a throw that
 * is not a `SearchError`, and `invalid` for a kind added in a later release.
 */
function failureOf(error: unknown, isOffline: () => boolean): SearchFailure {
  const kind = error instanceof SearchError ? error.kind : "network";
  if (kind === "network") {
    return isOffline() ? "offline" : "network";
  }
  return KNOWN_KINDS.has(kind) ? kind : "invalid";
}

/** What a search session holds. Replaced, never changed, so a change can be seen by identity. */
export interface SearchSnapshot {
  /** The text in the search box. */
  readonly query: string;
  /** Where the search stands. */
  readonly state: SearchState;
}

/**
 * What a search session reads each time it needs it, so a caller can hand over
 * the latest value (a provider, a catalogue, a handler) without rebuilding the
 * session.
 */
export interface SearchSessionInputs {
  /** The provider that finds places. */
  readonly provider: () => SearchProvider;
  /** Speaks a message through the app-wide announcer. */
  readonly announce: () => Announce;
  /** The catalogue that words a coordinate result's label. */
  readonly messages: () => MessageCatalogue;
  /** The box to favour results inside, read once as each search starts. */
  readonly getBias: () => Bounds | undefined;
  /**
   * The host's handler for a search that finds exactly one place, or
   * `undefined` when the host takes none. It returns `false` to decline.
   */
  readonly onPick: () => ((result: SearchResult) => boolean) | undefined;
  /**
   * Whether the device says it is offline, asked when a search gets no
   * answer, so the failure is worded by what was true then. Absent, it never
   * is.
   */
  readonly isOffline?: () => boolean;
}

/** A place search that can be observed, and the text and state it moves through. */
export interface SearchSession {
  /** The current snapshot; the same object until the text or the state changes. */
  readonly getSnapshot: () => SearchSnapshot;
  /** Calls `listener` after each change. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Sets the text as typed. Never searches: cancels a search and returns to `idle`. */
  readonly setQuery: (query: string) => void;
  /** Searches for the current text, unless it is too short or its own search is under way or shown. */
  readonly submit: () => void;
  /** Puts text in the box without searching: cancels a search and returns to `idle`. */
  readonly settle: (query: string) => void;
  /** Empties the box and cancels everything. */
  readonly clear: () => void;
  /** Searches for the current text again at once. */
  readonly retry: () => void;
  /** Aborts a search in flight without changing the snapshot; the session stays usable. */
  readonly dispose: () => void;
}

const IDLE: SearchState = { status: "idle" };
const EMPTY: SearchSnapshot = { query: "", state: IDLE };

/**
 * Place search over a `SearchProvider`, run only when the user submits. Text
 * that is a coordinate pair or a grid reference is answered here with one
 * result and never reaches the provider. Nothing is sent to the geocoder while
 * the person types, as the OpenStreetMap Foundation's Nominatim policy forbids
 * client-side autocomplete.
 *
 * Each search has its own `AbortController`, aborted by the next search, by a
 * change of text, by `clear` and `settle`, and by `dispose`; an aborted search
 * never changes the snapshot or announces anything. The count (or "No
 * results", or the error) is announced once the search settles, and an
 * identical outcome is not repeated for consecutive searches until the box is
 * emptied (text under {@link MIN_SEARCH_LENGTH}, `settle`, `clear`) or `retry`
 * is called. Nothing here reads the DOM.
 */
export function createSearchSession(
  inputs: SearchSessionInputs,
): SearchSession {
  const { getSnapshot, subscribe, show } = createSessionStore(EMPTY);
  const inFlight = createAbortable();
  let lastAnnounced: string | null = null;

  function showState(state: SearchState): void {
    show({ query: getSnapshot().query, state });
  }

  function announceOnce(
    message: Message,
    priority: "polite" | "assertive",
  ): void {
    // The same outcome, by key and parameters, is said once.
    const outcome = JSON.stringify(message);
    if (outcome === lastAnnounced) {
      return;
    }
    lastAnnounced = outcome;
    inputs.announce()(message, { priority });
  }

  /**
   * Takes the only result: the box shows its label, there is no list, and the
   * announcement names the place. It is said every time, because the person
   * pressed Enter and expects to hear that it worked.
   */
  function pickOnly(
    result: SearchResult,
    pick: (result: SearchResult) => boolean,
  ): boolean {
    if (!pick(result)) {
      return false;
    }
    lastAnnounced = null;
    show({ query: result.label, state: IDLE });
    inputs.announce()(announceSearchPicked(result.label), {
      priority: "polite",
    });
    return true;
  }

  function showResults(
    results: readonly SearchResult[],
    message: Message,
  ): void {
    const only = results.length === 1 ? results[0] : undefined;
    const pick = inputs.onPick();
    if (only && pick && pickOnly(only, pick)) {
      return;
    }
    showState({ status: "results", results });
    announceOnce(message, "polite");
  }

  function failed(error: unknown): void {
    const kind = failureOf(error, inputs.isOffline ?? NEVER_OFFLINE);
    showState({ status: "error", kind });
    announceOnce(announceSearchError(kind), "assertive");
  }

  async function run(text: string): Promise<void> {
    inFlight.abort();
    const coordinates = coordinateSearchResult(text, inputs.messages());
    if (coordinates !== null) {
      showResults([coordinates], announceCoordinateResult(coordinates.label));
      return;
    }
    const own = inFlight.next();
    showState({ status: "loading" });
    try {
      const results = await inputs.provider().search(text, {
        bias: inputs.getBias(),
        signal: own.signal,
      });
      if (own.signal.aborted) {
        return;
      }
      if (results.length === 0) {
        showState({ status: "empty" });
        announceOnce(announceNoResults(), "polite");
        return;
      }
      showResults(results, announceSearchResults(results.length));
    } catch (error) {
      if (own.signal.aborted || error instanceof PortAbortError) {
        return;
      }
      failed(error);
    }
  }

  function settle(query: string): void {
    inFlight.abort();
    lastAnnounced = null;
    show({ query, state: IDLE });
  }

  function trimmedQuery(): string | null {
    const trimmed = getSnapshot().query.trim();
    return trimmed.length < MIN_SEARCH_LENGTH ? null : trimmed;
  }

  return {
    getSnapshot,
    subscribe,
    setQuery(query) {
      inFlight.abort();
      if (query.trim().length < MIN_SEARCH_LENGTH) {
        lastAnnounced = null;
      }
      show({ query, state: IDLE });
    },
    submit() {
      const text = trimmedQuery();
      if (text === null) {
        return;
      }
      // Any state but idle or error belongs to this same text: setQuery and
      // settle are the only ways the text changes, and both return to idle.
      const { status } = getSnapshot().state;
      if (status !== "idle" && status !== "error") {
        return;
      }
      void run(text);
    },
    settle,
    clear() {
      settle("");
    },
    retry() {
      const text = trimmedQuery();
      if (text === null) {
        return;
      }
      lastAnnounced = null;
      void run(text);
    },
    dispose: inFlight.abort,
  };
}
