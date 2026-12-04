// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  DevicePreferencesValue,
  ReadingDirection,
  SearchProvider,
  Settings,
} from "@mapcairn/core";
import { usePreferences, useSearchProvider, useSettings } from "../../services";
import { useAnyStandIn } from "../../services/standIns";
import type { DirectionsPartServices } from "./directionsPart";
import type { FreeCentre } from "./freeCentreTarget";

/** What the Directions panel takes from the services, which a hook reads. */
export type DirectionsServiceReads = Omit<
  DirectionsPartServices,
  "centre" | "direction"
>;

/** What {@link directionsServiceReadsOf} reads from the services. */
export interface DirectionsServiceInputs {
  readonly settings: Pick<Settings, "units">;
  readonly preferences: Pick<DevicePreferencesValue, "reducedMotion">;
  readonly searchProvider: SearchProvider;
  /** Whether the search port only stands in for one. */
  readonly searchIsStandIn: boolean;
}

/** Works out what the Directions panel takes from the services, in one place. */
export function directionsServiceReadsOf({
  settings,
  preferences,
  searchProvider,
  searchIsStandIn,
}: DirectionsServiceInputs): DirectionsServiceReads {
  return {
    units: settings.units,
    reducedMotion: preferences.reducedMotion,
    searchProvider,
    hasPlaceSearch: !searchIsStandIn,
  };
}

/** Reads what the Directions panel takes from the services, in one place. Read it inside the services. */
export function useDirectionsServiceReads(): DirectionsServiceReads {
  return directionsServiceReadsOf({
    settings: useSettings().settings,
    preferences: usePreferences(),
    searchProvider: useSearchProvider(),
    searchIsStandIn: useAnyStandIn("search"),
  });
}

/**
 * What the Directions panel is given, from what the services say
 * ({@link useDirectionsServiceReads}) and the page: `freeCentre` is the middle
 * of the part of the map the sheet or side panel leaves free, so "at the map
 * centre" is never under the sheet. `direction` is the page's reading
 * direction, given rather than read.
 */
export function directionsServicesOf(
  reads: DirectionsServiceReads,
  freeCentre: FreeCentre,
  direction: ReadingDirection,
): DirectionsPartServices {
  return { ...reads, centre: freeCentre.position, direction };
}
