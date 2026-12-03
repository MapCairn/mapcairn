// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ReadingDirection } from "@mapcairn/core";
import type { ChromeGeometry } from "../../chrome/MapChrome";
import { usePreferences, useSearchProvider, useSettings } from "../../services";
import { useAnyStandIn } from "../../services/standIns";
import type { DirectionsPartServices } from "./directionsPart";
import { freeCentrePixelFor, freeCentrePosition } from "./freeCentreTarget";
import type { FreeCentreMap } from "./useFreeCentre";

/** What the Directions panel takes from the services, which a hook reads. */
export type DirectionsServiceReads = Omit<
  DirectionsPartServices,
  "centre" | "direction"
>;

/** Reads what the Directions panel takes from the services, in one place. Read it inside the services. */
export function useDirectionsServiceReads(): DirectionsServiceReads {
  const { settings } = useSettings();
  const { reducedMotion } = usePreferences();
  return {
    units: settings.units,
    reducedMotion,
    searchProvider: useSearchProvider(),
    hasPlaceSearch: !useAnyStandIn("search"),
  };
}

/**
 * What the Directions panel is given, from what the services say
 * ({@link useDirectionsServiceReads}) and the page: `geometry` says what the
 * sheet or side panel covers, and `map` is the map it is for, so "at the map
 * centre" is never under the sheet. `direction` is the page's reading
 * direction, given rather than read.
 */
export function directionsServicesOf(
  reads: DirectionsServiceReads,
  geometry: ChromeGeometry,
  map: FreeCentreMap,
  direction: ReadingDirection,
): DirectionsPartServices {
  const { adapter, view } = map;
  const pixel = freeCentrePixelFor(geometry, adapter, view.center, direction);
  return {
    ...reads,
    centre: () => freeCentrePosition(adapter, pixel),
    direction,
  };
}

/**
 * Reads what the Directions panel takes from the services and the page, in
 * one place, so the panel's part reads no context. Read it inside the
 * services.
 */
export function useDirectionsServices(
  geometry: ChromeGeometry,
  map: FreeCentreMap,
  direction: ReadingDirection,
): DirectionsPartServices {
  return directionsServicesOf(
    useDirectionsServiceReads(),
    geometry,
    map,
    direction,
  );
}
