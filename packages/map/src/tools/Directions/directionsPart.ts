// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { DirectionsPanelInputs } from "./directionsPanelBinding";

/** What the Directions panel is told from outside. */
export interface DirectionsPartProps
  extends Pick<
      DirectionsPanelInputs,
      "directions" | "pin" | "getBias" | "note"
    >,
    Partial<Pick<DirectionsPanelInputs, "headingLevel">> {}

/**
 * What the Directions panel takes from the services and the page: the units,
 * the device's motion preference, the search provider and whether it does
 * anything, the reading direction and the place "at the map centre" means.
 */
export type DirectionsPartServices = Pick<
  DirectionsPanelInputs,
  | "units"
  | "reducedMotion"
  | "searchProvider"
  | "online"
  | "hasPlaceSearch"
  | "direction"
  | "centre"
>;

/**
 * What the Directions panel is drawn from. The group headings are h3 unless
 * `headingLevel` says otherwise.
 */
export function directionsPart(
  { directions, pin, getBias, note, headingLevel = 3 }: DirectionsPartProps,
  services: DirectionsPartServices,
): DirectionsPanelInputs {
  return { ...services, directions, pin, getBias, note, headingLevel };
}
