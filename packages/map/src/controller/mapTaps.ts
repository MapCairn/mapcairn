// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapClickEvent, SurfaceKind } from "@mapcairn/core";
import type { MapReader } from "./types";

/** What a click on the map does while each surface is open. */
type TapHandlers = Readonly<
  Partial<Record<SurfaceKind, (event: MapClickEvent) => void>>
>;

/**
 * What a click or tap on the map means: each tool that takes taps, with what
 * it does with one. A surface not listed takes none.
 */
export function createMapTaps({ measurement, drawing, directions }: MapReader) {
  const handlers: TapHandlers = {
    measure: (event) => measurement.addPoint(event.latlng),
    draw: (event) => drawing.onMapClick(event),
    directions: (event) => directions.addStop(event.latlng),
  };
  return {
    /** Whether the open surface is a tool that takes the map's taps. */
    takes: (surface: SurfaceKind): boolean => handlers[surface] !== undefined,
    tap: (surface: SurfaceKind, event: MapClickEvent): void => {
      handlers[surface]?.(event);
    },
  };
}
