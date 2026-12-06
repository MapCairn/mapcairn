// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type LatLng,
  type MapPlacement,
  type PixelPoint,
  placePoint,
} from "@mapcairn/core";
import { nothing, svg, type TemplateResult } from "lit";
import { ifDefined } from "lit/directives/if-defined.js";
import { roundPixel, screenRadiusForMetres } from "./geometry";
import * as styles from "./overlays.css";

/**
 * What an overlay draws: SVG for the overlay layer, or `nothing` when there is
 * nothing to show, such as a point on the far side of a globe.
 */
export type OverlayDrawing = TemplateResult<2> | typeof nothing;

/** Half the length of each crosshair arm, in pixels. */
const CROSSHAIR_ARM_PX = 10;

/** The smallest radius drawn, so a very precise fix still shows a circle. */
const MIN_ACCURACY_RADIUS_PX = 8;

/**
 * A dropped pin, with its tip on `position`. It is left out while the point is
 * on the far side of a globe, and on a flat map it is drawn on the copy of the
 * world nearest the view centre. The shape is drawn with its tip at the
 * origin, so a translate puts the tip on the point.
 */
export function pinTemplate(
  placement: MapPlacement,
  position: LatLng,
  testId?: string,
): OverlayDrawing {
  const at = placePoint(position, placement);
  if (!at) {
    return nothing;
  }
  return svg`<g
    transform=${`translate(${roundPixel(at.x)} ${roundPixel(at.y)})`}
    data-testid=${ifDefined(testId)}
  >
    <path
      class=${styles.pinBody}
      d="M0 0 C-2 -7 -11 -13 -11 -23 A11 11 0 1 1 11 -23 C11 -13 2 -7 0 0 Z"
    ></path>
    <circle class=${styles.pinDot} cx="0" cy="-23" r="4"></circle>
  </g>`;
}

/**
 * The circle around a found location: `accuracyMetres` on the ground, at
 * `metresPerPixel`, no smaller than {@link MIN_ACCURACY_RADIUS_PX}. The outline
 * has a halo under it so it shows over any basemap. The halo's test id is
 * `testId` with `-halo` added.
 */
export function accuracyTemplate(
  placement: MapPlacement,
  metresPerPixel: number,
  center: LatLng,
  accuracyMetres: number,
  testId?: string,
): OverlayDrawing {
  const at = placePoint(center, placement);
  if (!at) {
    return nothing;
  }
  const cx = roundPixel(at.x);
  const cy = roundPixel(at.y);
  const r = roundPixel(
    screenRadiusForMetres(
      accuracyMetres,
      metresPerPixel,
      MIN_ACCURACY_RADIUS_PX,
    ),
  );
  return svg`<circle
    class=${styles.accuracyHalo}
    cx=${cx}
    cy=${cy}
    r=${r}
    data-testid=${ifDefined(testId === undefined ? undefined : `${testId}-halo`)}
  ></circle><circle
    class=${styles.accuracy}
    cx=${cx}
    cy=${cy}
    r=${r}
    data-testid=${ifDefined(testId)}
  ></circle>`;
}

function crossLines(
  className: string,
  x: number,
  y: number,
): TemplateResult<2> {
  const arm = CROSSHAIR_ARM_PX;
  return svg`<line class=${className} x1=${x - arm} y1=${y} x2=${x + arm} y2=${y}></line><line class=${className} x1=${x} y1=${y - arm} x2=${x} y2=${y + arm}></line>`;
}

/** A small crosshair at `at`, in pixels from the map's top left, over a halo. */
export function crosshairTemplate(
  at: PixelPoint,
  testId?: string,
): OverlayDrawing {
  const x = roundPixel(at.x);
  const y = roundPixel(at.y);
  return svg`<g data-testid=${ifDefined(testId)}>${crossLines(styles.crosshairHalo, x, y)}${crossLines(styles.crosshairLine, x, y)}</g>`;
}
