// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  Bounds,
  MessageCatalogue,
  SearchProvider,
  SearchResult,
  SuggestionProvider,
} from "@mapcairn/core";
import { useCallback } from "react";
import type { FocusTargets } from "../../chrome/focusTargets";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import type { Announce } from "../../ui/LiveRegion";
import { elementHost } from "./SearchPill.css";
import type { SearchPillElement } from "./SearchPillElement";
import type { SearchPillContent } from "./searchPillContent";

/** Props for {@link SearchPill}. */
export interface SearchPillProps {
  /**
   * Every word of the pill, with the landmark's name (`searchPillContent`).
   * Hand over the same object until a word changes, or the pill draws again on
   * every commit.
   */
  readonly content: SearchPillContent;
  /** The catalogue the search and the suggestions word their answers from. */
  readonly messages: MessageCatalogue;
  /** Speaks a message through the app-wide announcer. */
  readonly announce: Announce;
  /** Looks places up when the person submits. */
  readonly searchProvider: SearchProvider;
  /**
   * Suggests places as the person types. Without it the pill keeps
   * submit-only search.
   */
  readonly suggestionProvider?: SuggestionProvider;
  /** The chrome's focus targets, where the input registers itself. */
  readonly focus: FocusTargets;
  /** Called when the user picks a result, by click, tap or Enter. */
  readonly onSelect: (result: SearchResult) => void;
  /**
   * Returns the box to favour results inside, usually the visible map. Read
   * once when each search is submitted. Optional: a host that passes it sends
   * that box to its geocoder with every search, which can show where the
   * person is, so its privacy text must say so.
   */
  readonly getBias?: () => Bounds | undefined;
  /** Called when the input gains focus, for example to open the search surface. */
  readonly onFocus?: () => void;
  /** Called when the input loses focus, for example to close the search surface. */
  readonly onBlur?: () => void;
}

/**
 * The floating search pill: a 48px pill holding an ARIA 1.2 combobox and a
 * Search button, with the results in a listbox just below it. It tells the
 * `focus` targets where the input is, so that closing the search surface can
 * return focus to it.
 *
 * @remarks The pill is drawn by a private element (`SearchPillElement`), which
 *   also owns the search, the suggestions, the open list and the active option
 *   and holds the combobox's behaviour (its documentation has the keyboard).
 *   This part takes the words and the services the element needs (the two
 *   providers, the catalogue and the announcer) as properties, hands them on
 *   with a callback for what the host is told, and registers the input as the
 *   search focus target.
 *   The geocoder searches only on submit, never as the user types, because the
 *   OpenStreetMap Foundation's Nominatim policy forbids client-side
 *   autocomplete.
 */
export function SearchPill({
  content,
  messages,
  announce,
  searchProvider,
  suggestionProvider,
  focus,
  onSelect,
  getBias,
  onFocus,
  onBlur,
}: SearchPillProps) {
  const elements = useLoadedPrivateElements();
  // The focus targets are told about the input, not the element, which has no
  // box of its own for the tour to ring or scroll to.
  const registerInput = useCallback(
    (pill: SearchPillElement | null) =>
      focus.register("search", pill?.input ?? null),
    [focus],
  );
  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<SearchPillElement>
      tag={elements.value.search}
      className={elementHost}
      elementRef={registerInput}
      configure={(pill) => {
        pill.content = content;
        pill.searchProvider = searchProvider;
        pill.suggestionProvider = suggestionProvider;
        pill.messages = messages;
        pill.announce = announce;
        pill.getBias = getBias;
        pill.onSelect = onSelect;
        pill.onFocus = onFocus;
        pill.onBlur = onBlur;
      }}
    />
  );
}
