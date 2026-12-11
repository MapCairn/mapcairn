// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  DevicePreferencesValue,
  ReadingDirection,
  SearchProvider,
  Settings,
} from "@mapcairn/core";
import type { DirectionsPartServices } from "./directionsPart";
import type { FreeCentre } from "./freeCentreTarget";

/** What the Directions panel takes from the services. */
export type DirectionsServiceReads = Omit<
  DirectionsPartServices,
  "centre" | "direction"
>;

/** What {@link directionsServiceReadsOf} reads from the services. */
export interface DirectionsServiceInputs {
  readonly settings: Pick<Settings, "units">;
  readonly preferences: Pick<
    DevicePreferencesValue,
    "reducedMotion" | "online"
  >;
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
    online: preferences.online,
    searchProvider,
    hasPlaceSearch: !searchIsStandIn,
  };
}

/**
 * What the Directions panel is given, from what the services say
 * ({@link directionsServiceReadsOf}) and the page: `freeCentre` is the middle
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
