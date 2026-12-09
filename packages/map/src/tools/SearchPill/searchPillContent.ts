// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import { type SearchErrorWords, searchErrorWords } from "./searchErrorWords";

/** Every word the search pill says. */
export interface SearchPillContent {
  /** The name of the landmark the pill sits in. */
  readonly landmarkName: string;
  /** The name and the placeholder of the box. */
  readonly places: string;
  /** The name of the button that empties the box. */
  readonly clear: string;
  /** The name of the button that searches. */
  readonly submit: string;
  /** The name of the list while it holds suggestions. */
  readonly suggestions: string;
  /** The name of the list while it holds a search's results. */
  readonly results: string;
  /** The line shown while a search is under way. */
  readonly searching: string;
  /** The line shown when a search found nothing. */
  readonly nothingMatched: string;
  /** The line shown when the search could not be made, by why it could not. */
  readonly errors: SearchErrorWords;
  /** The text of the button that tries the search again. */
  readonly retry: string;
  /** The name of the button that opens the command palette. */
  readonly commands: string;
}

/**
 * What the search pill says, looked up in the catalogue key by key, so the
 * element it is drawn by holds no copy and calls no catalogue. The landmark's
 * name comes from the caller because it depends on the map's label.
 */
export function searchPillContent(
  messages: MessageCatalogue,
  landmarkName: string,
): SearchPillContent {
  const { t } = messages;
  return {
    landmarkName,
    places: t("tools.search.places", {}),
    clear: t("tools.search.clear", {}),
    submit: t("tools.search.label", {}),
    suggestions: t("tools.search.suggestions", {}),
    results: t("tools.search.results", {}),
    searching: t("tools.search.searching", {}),
    nothingMatched: t("tools.search.nothingMatched", {}),
    errors: searchErrorWords(messages),
    retry: t("tools.search.retry", {}),
    commands: t("chrome.bar.commands", {}),
  };
}
