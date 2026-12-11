// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  Bounds,
  MessageCatalogue,
  SearchProvider,
  SearchResult,
  SuggestionProvider,
} from "@mapcairn/core";
import type { FocusTargets } from "../../chrome/focusTargets";
import type { SearchRequest } from "../../controller/searchRequest";
import type { Announce } from "../../ui/LiveRegion";
import type { SearchPillContent } from "./searchPillContent";

/**
 * The Commands button of the pill, which opens a dialog and so says neither
 * that it is expanded nor that it is pressed. It is not a focus target: the
 * palette puts focus back where it was opened from.
 */
export interface SearchPillCommands {
  /**
   * Whether the bar also draws a Commands button. The pill then leaves its own
   * out where the chrome is too narrow to keep the placeholder beside it (see
   * `commandsRoom`), and otherwise always draws it.
   */
  readonly fallsBackToBar: boolean;
  /** The value of `aria-keyshortcuts`, naming the shortcut that does the same. */
  readonly keyShortcuts: string;
  /** Opens the command palette. */
  readonly onOpen: () => void;
}

/**
 * What the floating search pill is drawn from: a 48px pill holding an ARIA 1.2
 * combobox and a Search button, with the results in a listbox just below it.
 * The chrome tells the `focus` targets where the input is, so that closing the
 * search surface can return focus to it.
 *
 * @remarks The pill is drawn by a private element (`SearchPillElement`), which
 *   also owns the search, the suggestions, the open list and the active option
 *   and holds the combobox's behaviour (its documentation has the keyboard).
 *   `searchPillPart` hands it the words and the services it needs (the two
 *   providers, the catalogue and the announcer) as properties, with a callback
 *   for what the host is told. The geocoder searches only on submit, never as
 *   the user types, because the OpenStreetMap Foundation's Nominatim policy
 *   forbids client-side autocomplete.
 */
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
  /** Whether the device says it is online, which words a search that got no answer. */
  readonly online?: boolean;
  /**
   * Suggests places as the person types. Without it the pill keeps
   * submit-only search.
   */
  readonly suggestionProvider?: SuggestionProvider;
  /** The chrome's focus targets, where the input registers itself. */
  readonly focus: FocusTargets;
  /** Called when the user picks a result, by click, tap or Enter. */
  readonly onSelect: (result: SearchResult) => void;
  /** Called with the picked result when the user clears the box while it still holds that pick's label. */
  readonly onClear?: (result: SearchResult) => void;
  /**
   * Returns the box to favour results inside, usually the visible map. Read
   * once when each search is submitted. Optional: a host that passes it sends
   * that box to its geocoder with every search, which can show where the
   * person is, so its privacy text must say so.
   */
  readonly getBias?: () => Bounds | undefined;
  /**
   * A request from outside the box to search for some text. The pill takes
   * focus, sets its text and submits, exactly as Enter in the box does, then
   * calls `onRequestTaken` with the request's id. It acts on each request once.
   */
  readonly request?: SearchRequest | null;
  /** Called with the id of a request the pill has taken, so its holder lets it go. */
  readonly onRequestTaken?: (id: number) => void;
  /** Called when the input gains focus, for example to open the search surface. */
  readonly onFocus?: () => void;
  /** Called when the input loses focus, for example to close the search surface. */
  readonly onBlur?: () => void;
  /**
   * The Commands button, drawn between Clear and Search. Without it the pill
   * draws none.
   */
  readonly commands?: SearchPillCommands;
}
