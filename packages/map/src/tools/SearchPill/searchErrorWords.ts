// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceSearchError,
  formatMessage,
  type MessageCatalogue,
  type SearchErrorKind,
} from "@mapcairn/core";

/** The visible line for each kind of failed search. */
export type SearchErrorWords = Readonly<Record<SearchErrorKind, string>>;

/** No words yet, for an element before it is given its content. */
export const NO_SEARCH_ERROR_WORDS: SearchErrorWords = {
  offline: "",
  "rate-limited": "",
  failed: "",
  unauthorised: "",
};

/**
 * What a failed search shows, for each kind: the words of the message the
 * search session announces for it, so the eye and a screen reader are told the
 * same.
 */
export function searchErrorWords(messages: MessageCatalogue): SearchErrorWords {
  const words = (kind: SearchErrorKind) =>
    formatMessage(messages, announceSearchError(kind));
  return {
    offline: words("offline"),
    "rate-limited": words("rate-limited"),
    failed: words("failed"),
    unauthorised: words("unauthorised"),
  };
}
