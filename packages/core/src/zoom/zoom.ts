// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { DEGREES_TO_RADIANS, RADIANS_TO_DEGREES } from "../numbers/angles";
import { clamp } from "../numbers/clamp";
import type { LatLng, PixelPoint } from "../ports/geometry";

/**
 * Size in pixels of the tiles the normalized zoom number refers to.
 *
 * @internal
 */
export const NORMALIZED_TILE_SIZE = 256;

/**
 * Ground resolution at the equator at normalized zoom 0, in meters per pixel.
 *
 * @internal
 */
export const EQUATOR_METERS_PER_PIXEL_AT_ZOOM_0 = 156_543.033_928_040_97;

/**
 * The furthest latitude Web Mercator can show.
 *
 * @internal
 */
export const MAX_MERCATOR_LATITUDE = 85.051_128_779_806_59;

/**
 * Ground resolution at a latitude and normalized zoom, in meters per pixel.
 * The single implementation used by the scale bar, the accuracy circle and
 * measurement, on every engine.
 *
 * @internal
 */
export function metersPerPixel(
  latitude: number,
  normalizedZoom: number,
): number {
  const clamped = clamp(
    latitude,
    -MAX_MERCATOR_LATITUDE,
    MAX_MERCATOR_LATITUDE,
  );
  return (
    (EQUATOR_METERS_PER_PIXEL_AT_ZOOM_0 *
      Math.cos(clamped * DEGREES_TO_RADIANS)) /
    2 ** normalizedZoom
  );
}

function worldSize(normalizedZoom: number): number {
  return NORMALIZED_TILE_SIZE * 2 ** normalizedZoom;
}

/**
 * Projects a position to Web Mercator world pixels at a normalized zoom,
 * with the origin at the top-left of the world.
 *
 * @internal
 */
export function mercatorProject(
  position: LatLng,
  normalizedZoom: number,
): PixelPoint {
  const size = worldSize(normalizedZoom);
  const latitude = clamp(
    position.lat,
    -MAX_MERCATOR_LATITUDE,
    MAX_MERCATOR_LATITUDE,
  );
  const sine = Math.sin(latitude * DEGREES_TO_RADIANS);
  return {
    x: ((position.lng + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * size,
  };
}

/**
 * The inverse of {@link mercatorProject}.
 *
 * @internal
 */
export function mercatorUnproject(
  point: PixelPoint,
  normalizedZoom: number,
): LatLng {
  const size = worldSize(normalizedZoom);
  const n = Math.PI - (2 * Math.PI * point.y) / size;
  return {
    lat: RADIANS_TO_DEGREES * Math.atan(Math.sinh(n)),
    lng: (point.x / size) * 360 - 180,
  };
}
