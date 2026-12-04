// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FocusTargets } from "../chrome/focusTargets";
import type { MapController, TourView } from "../controller/types";
import type { MapContextValue } from "../host";
import { type TourCardProps, tourCardTour } from "../tools";
import type { MountTour } from "./types";

/** What the tour card is given besides whether its slot is hidden, which the chrome's state says. */
export type TourCardInputs = Omit<TourCardProps, "hidden">;

/** What the chrome of a mounted map takes from its tour. */
export interface TourParts {
  /** What the card is given for the chrome's tour slot, or null when there is none to show. */
  readonly card: TourCardInputs | null;
  /** Which side of the panel layout the card sits against. */
  readonly side: "start" | "end";
  /** A card is on screen, so the credits hold their first showing back. */
  readonly holdsCredits: boolean;
  /** Starts the tour from Help, or undefined when the page has no tour. */
  readonly start: (() => void) | undefined;
}

/**
 * The first-visit tour of a mounted map, from what the controller decides and
 * the page's words. The card is left out while the map is loading or cannot
 * run, because a card over a map that is not there has nothing to point at.
 */
export function mountedTour(
  controller: MapController,
  focus: FocusTargets,
  view: TourView,
  tour: MountTour | undefined,
  services: Pick<TourCardProps, "messages" | "announce" | "reducedMotion">,
  { loading, error }: Pick<MapContextValue, "loading" | "error">,
): TourParts {
  if (tour === undefined) {
    return { card: null, side: "start", holdsCredits: false, start: undefined };
  }
  const shown = view.state.status !== "off" && !loading && error === null;
  return {
    card: shown
      ? {
          ...services,
          focus,
          tour: tourCardTour(view, controller),
          welcome: tour.welcome,
          ending: tour.ending,
        }
      : null,
    side: view.step?.side ?? "start",
    holdsCredits: view.state.status !== "off",
    start: controller.startTour,
  };
}
