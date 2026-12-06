// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  isCoordinateText,
  type MessageCatalogue,
  type PaletteCommand,
  type PaletteGroup,
} from "@mapcairn/core";
import { MIN_SEARCH_LENGTH } from "../tools/SearchPill/searchSession";

/**
 * The id of the Search row. The row is the dialog's own and is made for the
 * text in the field, so it is not a command anyone registers.
 */
export const SEARCH_ROW_ID = "mapcairn.palette.search";

/** The group the Search row sits in. */
const PLACES_GROUP: PaletteGroup = {
  id: "mapcairn.palette.places",
  title: "palette.group.places",
  order: 0,
};

/** The Search row for one query, as a command the dialog lists and runs like any other. */
export interface SearchRow {
  readonly command: PaletteCommand;
  /** The text reads as coordinates, so the row, and its group, come before the commands. */
  readonly first: boolean;
}

/**
 * The row that hands the text in the field to the search box, or undefined
 * when the page has no search box (`searchFor` is undefined) or the text is
 * shorter than a search needs once trimmed. Nothing is sent while the row is
 * listed: choosing it calls `searchFor` with the trimmed text, and the search
 * box takes it from there under its own rules.
 */
export function searchRowOf(
  query: string,
  messages: MessageCatalogue,
  searchFor: ((text: string) => void) | undefined,
): SearchRow | undefined {
  const text = query.trim();
  if (searchFor === undefined || text.length < MIN_SEARCH_LENGTH) {
    return undefined;
  }
  return {
    first: isCoordinateText(text, messages),
    command: {
      id: SEARCH_ROW_ID,
      title: messages.t("palette.search", { query: text }),
      group: PLACES_GROUP,
      run: () => searchFor(text),
    },
  };
}
