// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Bounds, SearchResult } from "@mapcairn/core";
import { useCallback, useMemo } from "react";
import type { FocusTargets } from "../../chrome/focusTargets";
import { useLandmarkName } from "../../host/useLandmarkName";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import {
  useMessages,
  useSearchProvider,
  useSuggestionProvider,
} from "../../services/hooks";
import { useAnnounce } from "../../ui/LiveRegion";
import { elementHost } from "./SearchPill.css";
import type { SearchPillElement } from "./SearchPillElement";
import { searchPillContent } from "./searchPillContent";

/** Props for {@link SearchPill}. */
export interface SearchPillProps {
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
 *   This part looks up the words, hands the element the services it needs (the
 *   two providers, the catalogue and the announcer) and a callback for what
 *   the host is told, and registers the input as the search focus target.
 *   The geocoder searches only on submit, never as the user types, because the
 *   OpenStreetMap Foundation's Nominatim policy forbids client-side
 *   autocomplete.
 */
export function SearchPill({
  focus,
  onSelect,
  getBias,
  onFocus,
  onBlur,
}: SearchPillProps) {
  const messages = useMessages();
  const searchName = useLandmarkName("tools.search.label");
  const searchProvider = useSearchProvider();
  const suggestionProvider = useSuggestionProvider();
  const announce = useAnnounce();
  const elements = useLoadedPrivateElements();
  // A new object would draw the pill again on every commit, so the words are
  // rebuilt only when the catalogue or the landmark's name changes.
  const content = useMemo(
    () => searchPillContent(messages, searchName),
    [messages, searchName],
  );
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
