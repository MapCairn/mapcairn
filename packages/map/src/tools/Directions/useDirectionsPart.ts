// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ChromeGeometry } from "../../chrome/layoutContext";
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
    Partial<Pick<DirectionsPanelInputs, "headingLevel">> {
  /** What the sheet or side panel covers, so "at the map centre" is never under it. */
  readonly geometry: ChromeGeometry;
}

/**
 * What the Directions panel is drawn from. The group headings are h3 unless
 * `headingLevel` says otherwise. Read it inside the map context.
 */
export function useDirectionsPart({
  directions,
  pin,
  getBias,
  note,
  headingLevel = 3,
  geometry,
}: DirectionsPartProps): DirectionsPanelInputs {
  const { settings } = useSettings();
  const { reducedMotion } = usePreferences();
  const hasPlaceSearch = !useAnyStandIn("search");
  const { position } = useFreeCentre(geometry);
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
