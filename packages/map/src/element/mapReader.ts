// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapAdapter } from "@mapcairn/core";
import type { MapReader } from "../controller/types";
import type { DataLayers } from "../layers";
import type { DirectionsView, DrawView, MeasureView } from "../tools";

/** What {@link createMapReader} lends the controller, and from what. */
export interface MapReaderInputs {
  /** Says a message, naming the map by its label. */
  readonly announce: MapReader["announce"];
  readonly measure: Pick<MeasureView, "addPoint" | "clear">;
  readonly draw: Pick<DrawView, "onMapClick" | "discardDraft">;
  readonly directions: Pick<DirectionsView, "addStop">;
  readonly layers: Pick<DataLayers, "identifyAt" | "choose" | "cancelIdentify">;
  /** The middle of what the sheet or side panel leaves free of the map, read when asked. */
  readonly freeCentre: MapReader["freeCentre"];
  /** The map's adapter, or null while the engine is not there. */
  readonly adapter: MapAdapter | null;
  /** Whether a tap on a layer, and the I key, look for features. */
  readonly identifies: boolean;
}

/**
 * What the interface lends a map's controller: the announcer and the tools it
 * holds. Looking for features does nothing, and finds none, unless the map
 * `identifies` and its engine is there.
 */
export function createMapReader({
  announce,
  measure,
  draw,
  directions,
  layers,
  adapter,
  identifies,
  freeCentre,
}: MapReaderInputs): MapReader {
  return {
    announce,
    freeCentre,
    measurement: { addPoint: measure.addPoint, clear: measure.clear },
    drawing: { onMapClick: draw.onMapClick, discardDraft: draw.discardDraft },
    directions: { addStop: directions.addStop },
    identification: {
      drawnAt: (point) =>
        identifies ? (adapter?.featuresAt(point).length ?? 0) : 0,
      openDrawnAtCentre: () => {
        if (!identifies || !adapter) {
          return 0;
        }
        const hits = adapter.featuresAt(
          adapter.project(adapter.getView().center),
        );
        if (hits.length > 0) {
          layers.choose(hits, { focus: true });
        }
        return hits.length;
      },
      lookUp: async (place) => {
        if (!identifies || !adapter) {
          return null;
        }
        return layers.identifyAt(
          { latlng: place, zoom: adapter.getView().zoom },
          { focus: true },
        );
      },
      cancel: layers.cancelIdentify,
    },
  };
}
