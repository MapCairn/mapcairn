// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { DEGREES_TO_RADIANS } from "../numbers/angles";
import { clamp } from "../numbers/clamp";
import type { Bounds, LatLng } from "../ports/geometry";
import {
  EQUATOR_METERS_PER_PIXEL_AT_ZOOM_0,
  MAX_MERCATOR_LATITUDE,
  NORMALIZED_TILE_SIZE,
} from "../zoom/zoom";

/** Half a turn of longitude: the most a box reaches each side of its center. */
const HALF_TURN_DEGREES = 180;

/** Meters in one degree of latitude, on the sphere Web Mercator uses. */
const METERS_PER_DEGREE =
  (EQUATOR_METERS_PER_PIXEL_AT_ZOOM_0 * NORMALIZED_TILE_SIZE) / 360;

/**
 * The latitude and longitude box around a circle: `radiusMeters` north,
 * south, east and west of `center`. Used to fit a location fix's accuracy
 * circle on screen.
 *
 * @remarks Spherical, which is well within a pixel at the zooms a fix is
 *   shown at. A radius that is not a positive number gives the point itself.
 *   The latitudes are clamped to the Web Mercator world, and the
 *   east-west span is computed at a latitude no nearer the pole than Web
 *   Mercator reaches, so it stays finite. Longitudes are not clamped: a box
 *   across the antimeridian has `east` past 180 (or `west` below -180), as
 *   `shortestLongitudeSpan` gives, so a fit goes the short way. The box is
 *   never wider than the world.
 *
 * @internal
 */
export function boundsAroundPoint(
  center: LatLng,
  radiusMeters: number,
): Bounds {
  // Not Math.max: it would pass NaN through.
  const radius = Number.isNaN(radiusMeters) ? 0 : Math.max(radiusMeters, 0);
  const latitude = clamp(
    center.lat,
    -MAX_MERCATOR_LATITUDE,
    MAX_MERCATOR_LATITUDE,
  );
  const latSpan = radius / METERS_PER_DEGREE;
  const lngSpan = Math.min(
    radius / (METERS_PER_DEGREE * Math.cos(latitude * DEGREES_TO_RADIANS)),
    HALF_TURN_DEGREES,
  );
  return {
    south: clamp(
      latitude - latSpan,
      -MAX_MERCATOR_LATITUDE,
      MAX_MERCATOR_LATITUDE,
    ),
    west: center.lng - lngSpan,
    north: clamp(
      latitude + latSpan,
      -MAX_MERCATOR_LATITUDE,
      MAX_MERCATOR_LATITUDE,
    ),
    east: center.lng + lngSpan,
  };
}
