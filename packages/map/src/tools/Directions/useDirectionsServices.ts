// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ChromeGeometry } from "../../chrome/layoutContext";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { usePreferences, useSearchProvider, useSettings } from "../../services";
import { useAnyStandIn } from "../../services/standIns";
import type { DirectionsPartServices } from "./directionsPart";
import { useFreeCentre } from "./useFreeCentre";

/**
 * Reads what the Directions panel takes from the services and the page, in
 * one place, so the panel's part reads no context. Read it inside the
 * services and the map context; `geometry` says what the sheet or side panel
 * covers, so "at the map centre" is never under it.
 */
export function useDirectionsServices(
  geometry: ChromeGeometry,
): DirectionsPartServices {
  const { settings } = useSettings();
  const { reducedMotion } = usePreferences();
  const hasPlaceSearch = !useAnyStandIn("search");
  const { position } = useFreeCentre(geometry);
  const direction = useReadingDirection();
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
