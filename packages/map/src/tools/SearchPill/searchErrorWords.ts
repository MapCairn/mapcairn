// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceSearchError,
  formatMessage,
  type MessageCatalogue,
  type SearchFailure,
} from "@mapcairn/core";

/** The visible line for each kind of failed search. */
export type SearchErrorWords = Readonly<Record<SearchFailure, string>>;

/** No words yet, for an element before it is given its content. */
export const NO_SEARCH_ERROR_WORDS: SearchErrorWords = {
  offline: "",
  network: "",
  unauthorised: "",
  "rate-limited": "",
  server: "",
  invalid: "",
};

/**
 * What a failed search shows, for each kind: the words of the message the
 * search session announces for it, so the eye and a screen reader are told the
 * same.
 */
export function searchErrorWords(messages: MessageCatalogue): SearchErrorWords {
  const words = (failure: SearchFailure) =>
    formatMessage(messages, announceSearchError(failure));
  return {
    offline: words("offline"),
    network: words("network"),
    unauthorised: words("unauthorised"),
    "rate-limited": words("rate-limited"),
    server: words("server"),
    invalid: words("invalid"),
  };
}
