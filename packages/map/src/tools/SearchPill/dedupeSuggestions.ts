// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LatLng, SearchResult } from "@mapcairn/core";

/**
 * How far apart, in degrees, two places with the same name may lie and still
 * be one place: about 110 metres of latitude, a short walk.
 */
const SAME_PLACE_DEGREES = 0.001;

/** Combining marks that accents leave once a letter is decomposed. */
const MARKS = /\p{M}/gu;

/** Text as compared: no case, no accents, one space between words. */
function plain(text: string | undefined): string {
  return (text ?? "")
    .normalize("NFD")
    .replace(MARKS, "")
    .toLowerCase()
    .split(/\s+/u)
    .filter((word) => word !== "")
    .join(" ");
}

function lieClose(a: LatLng, b: LatLng): boolean {
  return (
    Math.abs(a.lat - b.lat) <= SAME_PLACE_DEGREES &&
    Math.abs(a.lng - b.lng) <= SAME_PLACE_DEGREES
  );
}

function samePlace(a: SearchResult, b: SearchResult): boolean {
  return (
    plain(a.label) === plain(b.label) &&
    (plain(a.secondaryLabel) === plain(b.secondaryLabel) ||
      lieClose(a.centre, b.centre))
  );
}

/**
 * Drops the suggestions that are the same place as an earlier one, so a town
 * and its boundary, which a geocoder lists as two features, show as one line.
 * Two places are the same when their names match and either their areas match
 * or they lie within a short walk of each other; a different name at the same
 * position is a different place. The first of each stays, so the order does
 * not change. The list itself comes back when nothing repeats.
 */
export function dedupeSuggestions(
  results: readonly SearchResult[],
): readonly SearchResult[] {
  const kept: SearchResult[] = [];
  for (const result of results) {
    if (!kept.some((earlier) => samePlace(earlier, result))) {
      kept.push(result);
    }
  }
  return kept.length === results.length ? results : kept;
}
