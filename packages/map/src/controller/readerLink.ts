// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapReader } from "./types";

/**
 * The reader connected to a controller, as one object that stays the same:
 * what is said, measured, drawn or given as a stop while none is connected
 * goes nowhere.
 */
export function createReaderLink() {
  let connected: MapReader | undefined;
  const reader: MapReader = {
    announce: (message) => connected?.announce(message),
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
