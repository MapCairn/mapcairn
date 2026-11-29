// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ReactNode } from "react";
import type { MapController, TourView } from "../controller/types";
import { useMap } from "../host";
import { TourCard } from "../tools";
import type { MountTour } from "./types";

/** What the chrome of a mounted map takes from its tour. */
export interface TourParts {
  /** The card for the chrome's tour slot, or null when there is none to show. */
  readonly card: ReactNode;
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
export function useMountedTour(
  controller: MapController,
  view: TourView,
  tour: MountTour | undefined,
): TourParts {
  const { loading, error } = useMap();
  if (tour === undefined) {
    return { card: null, side: "start", holdsCredits: false, start: undefined };
  }
  const shown = view.state.status !== "off" && !loading && error === null;
  return {
    card: shown ? (
      <TourCard
        tour={{
          state: view.state,
          steps: tour.steps,
          step: view.step,
          focusRequest: view.focusRequest,
          start: controller.takeTour,
          next: controller.nextTourStep,
          skip: controller.skipTour,
          close: controller.closeTour,
        }}
        welcome={tour.welcome}
        ending={tour.ending}
      />
    ) : null,
    side: view.step?.side ?? "start",
    holdsCredits: view.state.status !== "off",
    start: controller.startTour,
  };
}
