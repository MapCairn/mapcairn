// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type LatLng,
  type MapPlacement,
  type PixelPoint,
  placePath,
  placePoint,
  visibleRuns,
} from "@mapcairn/core";
import { nothing, svg, type TemplateResult } from "lit";
import { ifDefined } from "lit/directives/if-defined.js";
import { roundPixel, screenRadiusForMetres, toSvgPoints } from "./geometry";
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

/** Radius of a measure vertex, in pixels. */
const MEASURE_VERTEX_RADIUS_PX = 5;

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

/** A line with a halo beneath it, open or closed. */
function haloLine(
  points: readonly PixelPoint[],
  closed: boolean,
  className: string,
): TemplateResult<2> {
  const svgPoints = toSvgPoints(points);
  return closed
    ? svg`<polygon class=${styles.measureHalo} points=${svgPoints}></polygon><polygon class=${className} points=${svgPoints}></polygon>`
    : svg`<polyline class=${styles.measureHalo} points=${svgPoints}></polyline><polyline class=${className} points=${svgPoints}></polyline>`;
}

/**
 * The measuring tool's drawing: vertices, the line between them and, for an
 * area, the closed polygon and its fill, with the pointer's dashed preview.
 *
 * @remarks Segments go the short way across the antimeridian. On a globe each
 *   segment follows its great circle, the path the measured distance runs
 *   along, and stops at the horizon: a vertex beyond it is not drawn, and the
 *   fill and the closing edge of an area are drawn whole only while all of
 *   the outline is in sight.
 */
export function measureTemplate(
  placement: MapPlacement,
  points: readonly LatLng[],
  mode: "distance" | "area",
  hover?: LatLng,
  testId?: string,
): OverlayDrawing {
  const area = mode === "area";
  const path = placePath(points, area && points.length >= 3, placement);
  const filled = area && path.whole && points.length >= 2;
  const hoverFill =
    filled && hover ? placePath([...points, hover], true, placement) : null;
  const fill = filled ? (hoverFill ?? path) : null;
  const last = points.at(-1);
  const first = points[0];
  const preview =
    hover && last && first
      ? placePath(
          area && points.length >= 2 ? [last, hover, first] : [last, hover],
          false,
          placement,
        )
      : null;
  const lines =
    path.closed && path.whole
      ? [{ points: path.pixels, closed: true }]
      : visibleRuns(path).map((run) => ({ points: run, closed: false }));
  const vertices = path.vertices.flatMap((pixelIndex) => {
    const at = path.visible[pixelIndex] ? path.pixels[pixelIndex] : null;
    return at ? [at] : [];
  });
  return svg`<g data-testid=${ifDefined(testId)} data-mode=${mode}>
    ${
      fill?.whole && fill.pixels.length >= 3
        ? svg`<polygon class=${styles.measureFill} points=${toSvgPoints(fill.pixels)}></polygon>`
        : nothing
    }
    ${lines.map((line) => haloLine(line.points, line.closed, styles.measureLine))}
    ${(preview ? visibleRuns(preview) : []).map((run) => haloLine(run, false, styles.measurePreview))}
    ${vertices.map(
      (at) =>
        svg`<circle class=${styles.measureVertex} cx=${roundPixel(at.x)} cy=${roundPixel(at.y)} r=${MEASURE_VERTEX_RADIUS_PX}></circle>`,
    )}
  </g>`;
}
