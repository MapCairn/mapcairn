// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapReader } from "./types";

/**
 * The reader connected to a controller, as one object that stays the same:
 * what is said, measured, drawn or given as a stop while none is connected
 * goes nowhere, and a lookup then finds nothing.
 */
export function createReaderLink() {
  let connected: MapReader | undefined;
  const reader: MapReader = {
    announce: (message, options) => connected?.announce(message, options),
    freeCentre: () => connected?.freeCentre() ?? null,
    identification: {
      drawnAt: (point) => connected?.identification.drawnAt(point) ?? 0,
      openDrawnAtCentre: () =>
        connected?.identification.openDrawnAtCentre() ?? 0,
      lookUp: (place) =>
        connected?.identification.lookUp(place) ?? Promise.resolve(null),
      cancel: () => connected?.identification.cancel() ?? false,
    },
    measurement: {
      addPoint: (point) => connected?.measurement.addPoint(point),
      clear: () => connected?.measurement.clear(),
    },
    drawing: {
      onMapClick: (event) => connected?.drawing.onMapClick(event),
      discardDraft: () => connected?.drawing.discardDraft(),
    },
    directions: {
      addStop: (position) => connected?.directions.addStop(position),
    },
  };
  return {
    reader,
    connect: (next: MapReader): (() => void) => {
      connected = next;
      return () => {
        if (connected === next) {
          connected = undefined;
        }
      };
    },
  };
}
