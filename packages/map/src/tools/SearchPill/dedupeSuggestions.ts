// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type LatLng,
  measureLineDistance,
  type SearchResult,
} from "@mapcairn/core";

/**
 * How far apart, in kilometres, two places with the same name and the same
 * area may lie and still be one place: a town and its boundary, whose centres
 * differ by less than a kilometre.
 */
const SAME_AREA_KM = 5;

/**
 * How far apart, in kilometres, two places with the same name may lie and
 * still be one place whatever their areas say: a short walk.
 */
const SHORT_WALK_KM = 0.1;

/** Combining marks that accents leave once a letter is decomposed. */
const MARKS = /\p{M}/gu;

/** Text as compared: no case, no combining accents, one space between words. */
function plain(text: string | undefined): string {
  return (text ?? "")
    .normalize("NFD")
    .replace(MARKS, "")
    .toLowerCase()
    .split(/\s+/u)
    .filter((word) => word !== "")
    .join(" ");
}

/** The great-circle distance between two places, in kilometres. */
function kilometresBetween(a: LatLng, b: LatLng): number {
  return (
    measureLineDistance([
      [a.lng, a.lat],
      [b.lng, b.lat],
    ]) ?? 0
  );
}

function samePlace(a: SearchResult, b: SearchResult): boolean {
  if (plain(a.label) !== plain(b.label)) {
    return false;
  }
  const apart = kilometresBetween(a.centre, b.centre);
  const area = plain(a.secondaryLabel);
  const sameArea = area !== "" && area === plain(b.secondaryLabel);
  return apart <= SHORT_WALK_KM || (sameArea && apart <= SAME_AREA_KM);
}

/**
 * Drops the suggestions that are the same place as an earlier one, so a town
 * and its boundary, which a geocoder lists as two features, show as one line.
 * Two places are the same when their names match and either they lie within
 * about a hundred metres of each other, or they share an area (a second line
 * that is not empty) and lie within about five kilometres. Names and areas are
 * compared without case, combining accents or extra spaces. A different name at
 * the same position is a different place. The first of each stays, so the
 * order does not change. The list itself comes back when nothing repeats.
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
