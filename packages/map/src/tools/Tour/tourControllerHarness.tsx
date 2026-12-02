// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
  type LayersUrlState,
  type TourStep,
} from "@mapcairn/core";
import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { createMapController } from "../../controller/createMapController";
import type { MapController } from "../../controller/types";
import { useServices } from "../../services";
import { useAnnounce } from "../../ui/LiveRegion";
import { type TourCardTour, tourCardTour } from "./TourCard";

/** What {@link useControlledTour} is given. */
export interface ControlledTourOptions {
  /** The steps to take, in order. */
  readonly steps: readonly TourStep[];
  /** The tour's version, stored in `Settings.tourSeen` once answered. */
  readonly version: number;
}

/** The layers a test turns on, named by their ids. */
export function layersOn(...ids: string[]): LayersUrlState {
  return { enabled: ids, controls: {} };
}

/**
 * Test support: the first-visit tour as the mounted map runs it, from a real
 * controller over the services in context, so the card is tested against the
 * state it is given in the page and not against a copy of it. The controller
 * announces through the page's announcer, as the mounted chrome connects it.
 * A tour that is not offered is one whose version the settings already hold.
 * The controller is made once and disposed on unmount, so under `StrictMode`
 * (which runs the effects twice) a disposed controller would be reused: tests
 * that use it do not render in `StrictMode`.
 *
 * @returns The controller, to do what the person does, and the card's props.
 */
export function useControlledTour({ steps, version }: ControlledTourOptions): {
  readonly controller: MapController;
  readonly tour: TourCardTour;
} {
  const services = useServices();
  const announce = useAnnounce();
  const [controller] = useState(() =>
    createMapController({
      services,
      basemaps: BUILT_IN_BASEMAP_CATALOGUE,
      pageView: { center: { lat: 0, lng: 0 }, zoom: 2, bearing: 0 },
      pageBasemapId: null,
      centre: () => null,
      tour: { steps, version },
    }),
  );
  useLayoutEffect(
    () =>
      controller.connect({
        announce,
        measurement: { addPoint: () => {}, clear: () => {} },
        drawing: { onMapClick: () => {}, discardDraft: () => {} },
        directions: { addStop: () => {} },
        identification: {
          drawnAt: () => 0,
          openDrawnAtCentre: () => 0,
          lookUp: async () => null,
          cancel: () => false,
        },
      }),
    [controller, announce],
  );
  // Apart from the connection, which follows the announcer, so a new announcer
  // does not dispose a controller the card is still reading.
  useLayoutEffect(() => () => controller.dispose(), [controller]);
  const { tour } = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );
  return { controller, tour: tourCardTour(tour, controller) };
}
