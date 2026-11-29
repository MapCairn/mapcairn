// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceNoFeaturesHere,
  type LatLng,
  type MapClickEvent,
  openSheet,
  setDetent,
  wrapLongitude,
} from "@mapcairn/core";
import { REVEAL_DETENT } from "../layers/reveal";
import type { Surfaces } from "./surfaces";
import type { MapReader } from "./types";

/** What the controller asks of the layers and the map, and who holds the map's centre. */
export interface IdentifyingOptions {
  readonly surfaces: Surfaces;
  readonly reader: MapReader;
  /** Whether the open surface is a tool that takes the map's taps. */
  readonly takesTaps: () => boolean;
  /** Where the live map is centred, or null while there is none. */
  readonly centre: () => LatLng | null;
  /** Brings the controller in step after the surface changed outside a call a reader made. */
  readonly changed: () => void;
}

/**
 * Finding out what is at a place on one map: what a tap or the I key asks, when
 * a card opens, and when a lookup in flight ends. The reader holds the layers.
 */
export function createIdentifying({
  surfaces,
  reader,
  takesTaps,
  centre,
  changed,
}: IdentifyingOptions) {
  const { identification } = reader;

  /** Opens the sheet on the Layers section, at a detent the card and the map share. */
  const openFeature = (): void => {
    surfaces.dispatch(openSheet("layers"));
    if (surfaces.current().sheetDetent === "peek") {
      surfaces.dispatch(setDetent(REVEAL_DETENT));
    }
    changed();
  };

  /** Asks at a place, and opens what was found. Resolves with what the reader's lookup does. */
  const lookUp = async (place: LatLng) => {
    const outcome = await identification.lookUp(place);
    if (outcome !== null && outcome.found > 0) {
      openFeature();
    }
    return outcome;
  };

  return {
    openFeature,
    /** Ends a lookup in flight, and returns whether there was one. */
    cancel: (): boolean => identification.cancel(),
    tap: (event: MapClickEvent): void => {
      if (identification.drawnAt(event.point) === 0) {
        void lookUp(event.latlng);
      }
    },
    revealMap: (): void => {
      if (surfaces.current().surface === "sheet") {
        surfaces.dispatch(setDetent(REVEAL_DETENT));
        changed();
      }
    },
    atCentre: async (): Promise<void> => {
      const at = centre();
      if (at === null) {
        return;
      }
      if (identification.openDrawnAtCentre() > 0) {
        openFeature();
        return;
      }
      // A tool that owns the taps asks no layer, so the key does not either.
      if (takesTaps()) {
        reader.announce(announceNoFeaturesHere(), { keep: true });
        return;
      }
      const outcome = await lookUp({ lat: at.lat, lng: wrapLongitude(at.lng) });
      if (outcome?.asked === 0) {
        reader.announce(announceNoFeaturesHere(), { keep: true });
      }
    },
  };
}
