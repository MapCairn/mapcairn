// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { usePreferences, useSearchProvider, useSettings } from "../../services";
import { useAnyStandIn } from "../../services/standIns";
import type { DirectionsPanelInputs } from "./directionsPanelBinding";
import { useFreeCentre } from "./useFreeCentre";

/** What the Directions panel is told from outside. */
export interface DirectionsPartProps
  extends Pick<
      DirectionsPanelInputs,
      "directions" | "pin" | "getBias" | "note"
    >,
    Partial<Pick<DirectionsPanelInputs, "headingLevel">> {}

/**
 * What the Directions panel is drawn from. The group headings are h3 unless
 * `headingLevel` says otherwise. Read it inside the map context and the
 * chrome: outside the chrome the free centre ignores the panel.
 */
export function useDirectionsPart({
  directions,
  pin,
  getBias,
  note,
  headingLevel = 3,
}: DirectionsPartProps): DirectionsPanelInputs {
  const { settings } = useSettings();
  const { reducedMotion } = usePreferences();
  const hasPlaceSearch = !useAnyStandIn("search");
  const { position } = useFreeCentre();
  const direction = useReadingDirection();
  const searchProvider = useSearchProvider();
  return {
    directions,
    pin,
    getBias,
    note,
    headingLevel,
    units: settings.units,
    centre: position,
    direction,
    reducedMotion,
    searchProvider,
    hasPlaceSearch,
  };
}
