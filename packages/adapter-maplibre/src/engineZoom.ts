// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * Add this to a normalized zoom to get MapLibre's own zoom number.
 * @remarks The normalized zoom follows the 256 px tile convention used by
 *   OpenStreetMap tile numbering, the URL and the saved view. MapLibre counts
 *   512 px tiles, so the same visual scale is one lower. A 256 px raster
 *   source in MapLibre still requests the tile level equal to the normalized
 *   zoom, so nothing else needs converting.
 */
export const ENGINE_ZOOM_OFFSET = -1;

/**
 * Converts a normalized zoom to MapLibre's zoom number.
 */
export function toEngineZoom(normalizedZoom: number): number {
  return normalizedZoom + ENGINE_ZOOM_OFFSET;
}

/**
 * Converts MapLibre's zoom number to the normalized zoom.
 */
export function toNormalizedZoom(engineZoom: number): number {
  return engineZoom - ENGINE_ZOOM_OFFSET;
}
