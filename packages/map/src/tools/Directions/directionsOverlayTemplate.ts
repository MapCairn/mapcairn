// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type DirectionStop,
  type MapPlacement,
  type PixelPoint,
  placePoint,
  stopLetter,
} from "@mapcairn/core";
import { svg } from "lit";
import { ifDefined } from "lit/directives/if-defined.js";
import { roundPixel } from "../../host/overlays/geometry";
import {
  crosshairTemplate,
  type OverlayDrawing,
} from "../../host/overlays/overlayTemplates";
import * as styles from "./Directions.css";

/** Radius of a stop's disc, in pixels. */
const STOP_DISC_RADIUS_PX = 12;

/**
 * The stops of a set of directions, drawn as lettered discs (the letters mean
 * it never depends on colour), and, when `crosshairAt` is given, the
 * crosshair that shows where "Add stop at map centre" will put a stop. A stop
 * on the far side of a globe is left out.
 */
export function directionsOverlayTemplate(
  placement: MapPlacement,
  stops: readonly DirectionStop[],
  crosshairAt: PixelPoint | null,
  testId?: string,
): OverlayDrawing {
  const discs = stops.map((stop, index) => {
    const at = placePoint(stop.position, placement);
    return at
      ? svg`<g
          transform=${`translate(${roundPixel(at.x)} ${roundPixel(at.y)})`}
          data-testid="directions-stop"
        >
          <circle class=${styles.stopDisc} r=${STOP_DISC_RADIUS_PX}></circle>
          <text class=${styles.stopLetter}>${stopLetter(index)}</text>
        </g>`
      : null;
  });
  return svg`<g data-testid=${ifDefined(testId)}>${discs}${
    crosshairAt ? crosshairTemplate(crosshairAt, "directions-crosshair") : null
  }</g>`;
}
