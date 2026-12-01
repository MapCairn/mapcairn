// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { SearchResult } from "@mapcairn/core";
import type { SearchState } from "./searchSession";

const NO_OPTIONS: readonly SearchResult[] = [];

/**
 * The options the listbox holds: the results of a submitted search, or, while
 * nothing has been submitted for the text, the suggestions for it. A search
 * under way, empty or failed holds none, so an old suggestion never sits under
 * its message. The empty list is one constant, so a list that stays empty is
 * the same list and keeps the active option's reset rule simple.
 */
export function listedOptions(
  state: SearchState,
  suggestions: readonly SearchResult[],
): readonly SearchResult[] {
  if (state.status === "results") {
    return state.results;
  }
  return state.status === "idle" ? suggestions : NO_OPTIONS;
}

/**
 * The option an arrow key makes active, wrapping at the ends. ArrowDown from
 * no active option (`from` is -1) starts at the first and ArrowUp at the last.
 *
 * @param key The arrow pressed.
 * @param from The active option's index, or -1 when none is active.
 * @param count How many options there are, at least one.
 */
export function nextActiveIndex(
  key: "ArrowDown" | "ArrowUp",
  from: number,
  count: number,
): number {
  const last = count - 1;
  if (key === "ArrowDown") {
    return from >= last ? 0 : from + 1;
  }
  return from <= 0 ? last : from - 1;
}
