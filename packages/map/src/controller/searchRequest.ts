// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * A request, from somewhere other than the box, for the search box to search
 * for some text. It lives in the controller's state until the box has taken
 * it, and nothing writes it to the link, the settings or the saved view.
 */
export interface SearchRequest {
  /** Tells this request from another for the same text, so asking twice searches twice. */
  readonly id: number;
  /** The text to search for, as the person typed it, trimmed. */
  readonly text: string;
}

/** Holds the one search request that is waiting for the search box. */
export interface SearchRequests {
  /** The request waiting for the box, or null. */
  readonly current: () => SearchRequest | null;
  /** Replaces what is waiting with a new request for `text`. */
  readonly ask: (text: string) => void;
  /** Drops the request with this id. A newer request, which has another id, stays. */
  readonly take: (id: number) => void;
}

/** Makes the holder of one map's search request. */
export function createSearchRequests(): SearchRequests {
  let waiting: SearchRequest | null = null;
  let issued = 0;
  return {
    current: () => waiting,
    ask(text) {
      issued += 1;
      waiting = { id: issued, text };
    },
    take(id) {
      if (waiting?.id === id) {
        waiting = null;
      }
    },
  };
}
