// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ReadingDirection } from "@mapcairn/core";
import type { ChromeGeometry } from "../../chrome/layoutContext";
import { usePreferences, useSearchProvider, useSettings } from "../../services";
import { useAnyStandIn } from "../../services/standIns";
import type { DirectionsPartServices } from "./directionsPart";
import { type FreeCentreMap, useFreeCentre } from "./useFreeCentre";

/**
 * Reads what the Directions panel takes from the services and the page, in
 * one place, so the panel's part reads no context. Read it inside the
 * services; `geometry` says what the sheet or side panel covers, and `map`
 * is the map it is for, so "at the map centre" is never under the sheet.
 * `direction` is the page's reading direction, given rather than read.
 */
export function useDirectionsServices(
  geometry: ChromeGeometry,
  map: FreeCentreMap,
  direction: ReadingDirection,
): DirectionsPartServices {
  const { settings } = useSettings();
  const { reducedMotion } = usePreferences();
  const hasPlaceSearch = !useAnyStandIn("search");
  const { position } = useFreeCentre(geometry, map, direction);
  const searchProvider = useSearchProvider();
  return {
    units: settings.units,
    centre: position,
    direction,
    reducedMotion,
    searchProvider,
    hasPlaceSearch,
  };
}
