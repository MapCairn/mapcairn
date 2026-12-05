// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LatLng } from "@mapcairn/core";
import {
  pixelOf,
  placeAt,
  type RevealGeometry,
  type RevealMap,
  uncoverOffset,
} from "../layers/reveal";

/** What a new pin is brought into view from. */
export interface PinRevealInputs {
  /** Counts the pins that opened their sheet, or 0 while no pin's sheet is open. */
  readonly request: number;
  readonly pin: LatLng | null;
  /** The map's adapter, or null while the engine is not there. */
  readonly map: RevealMap | null;
  readonly geometry: RevealGeometry;
}

/**
 * Pans the map once for each new pin that the sheet or side panel it opened
 * would hide, as a tapped feature is. A pin that shows is left where it is, and
 * so is one on a world too small to reach the free part, such as a globe zoomed
 * far out. In the side panel layout it waits for the panel to say where it ends.
 */
export function createPinReveal() {
  let answered = 0;
  return ({ request, pin, map, geometry }: PinRevealInputs): void => {
    const unmeasured =
      geometry.layout === "panel" && geometry.panelEdge === null;
    if (request === 0 || request === answered || !pin || !map || unmeasured) {
      return;
    }
    answered = request;
    const shown = pixelOf(map, pin);
    const offset = uncoverOffset(shown, geometry);
    if (
      offset &&
      placeAt(map, { x: shown.x - offset.dx, y: shown.y - offset.dy })
    ) {
      map.panBy(offset.dx, offset.dy);
    }
  };
}
