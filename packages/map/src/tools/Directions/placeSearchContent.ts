// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalogue, SearchResult } from "@mapcairn/core";
import {
  type SearchErrorWords,
  searchErrorWords,
} from "../SearchPill/searchErrorWords";

/** Every fixed word the Directions place search says. */
export interface PlaceSearchContent {
  /** The group's heading. */
  readonly heading: string;
  /** The name of the form. */
  readonly form: string;
  /** The name of the text box. */
  readonly input: string;
  /** The placeholder of the text box. */
  readonly placeholder: string;
  /** The text of the button that searches. */
  readonly submit: string;
  /** The line shown when a search found nothing. */
  readonly nothingMatched: string;
  /** The line shown when the search could not be made, by why it could not. */
  readonly errors: SearchErrorWords;
  /** The text of the button that tries the search again. */
  readonly retry: string;
  /** The name of the list of results. */
  readonly placesFound: string;
}

/**
 * What the place search says, looked up in the catalogue key by key, so the
 * element that draws it holds no copy of its own.
 */
export function placeSearchContent(
  messages: MessageCatalogue,
): PlaceSearchContent {
  const { t } = messages;
  return {
    heading: t("tools.directions.searchHeading", {}),
    form: t("tools.directions.searchForm", {}),
    input: t("tools.directions.searchInput", {}),
    placeholder: t("tools.directions.searchPlaceholder", {}),
    submit: t("tools.search.label", {}),
    nothingMatched: t("tools.search.nothingMatched", {}),
    errors: searchErrorWords(messages),
    retry: t("tools.search.retry", {}),
    placesFound: t("tools.directions.placesFound", {}),
  };
}

/**
 * The text of the button that adds a found place as a stop: its label, with
 * its second line after a comma when it has one. It depends on the result, so
 * the element asks for it as it draws each one.
 */
export function addPlaceLabel(
  { t }: MessageCatalogue,
  place: SearchResult,
): string {
  return t("tools.directions.addPlace", {
    place: place.secondaryLabel
      ? t("common.commaJoined", {
          first: place.label,
          second: place.secondaryLabel,
        })
      : place.label,
  });
}
