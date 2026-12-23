// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapProjection } from "../ports/map";
import { metersPerPixel } from "../zoom/zoom";

/**
 * Ground resolution, in meters per pixel, at `latitude` on a map of the given
 * shape whose view is centered at `centerLatitude` and normalized `zoom`.
 *
 * @remarks On a flat map this is the Web Mercator resolution at `latitude`,
 *   which shrinks with its cosine. On a globe there is one scale for the
 *   whole sphere: MapLibre GL JS 6.17 (`getGlobeRadiusPixels` in
 *   `src/geo/projection/globe_utils.ts`) makes the globe's radius
 *   `worldSize / (2π) / cos(center latitude)`, so a feature at the view
 *   center is the same size on the globe as on the flat map, and a feature
 *   anywhere else facing the camera is that size too (less where the sphere
 *   turns away toward the horizon). So the globe's resolution is the flat
 *   resolution at the center latitude, whatever `latitude` is asked about. At
 *   the view center both shapes agree, which is what the scale bar shows.
 *   From normalized zoom 12 to 13 the engine blends the globe into the flat
 *   map; the view there spans a fraction of a degree, so the two answers
 *   differ by under one percent.
 *
 * @internal
 */
export function mapMetersPerPixel(
  projection: MapProjection,
  latitude: number,
  centerLatitude: number,
  zoom: number,
): number {
  return metersPerPixel(
    projection === "globe" ? centerLatitude : latitude,
    zoom,
  );
}
