// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * Add this to a normalised zoom to get MapLibre's own zoom number.
 * @remarks The normalised zoom follows the 256 px tile convention used by
 *   OpenStreetMap tile numbering, the URL and the saved view. MapLibre counts
 *   512 px tiles, so the same visual scale is one lower. A 256 px raster
 *   source in MapLibre still requests the tile level equal to the normalised
 *   zoom, so nothing else needs converting.
 */
export const ENGINE_ZOOM_OFFSET = -1;

/**
 * Converts a normalised zoom to MapLibre's zoom number.
 */
export function toEngineZoom(normalisedZoom: number): number {
  return normalisedZoom + ENGINE_ZOOM_OFFSET;
}

/**
 * Converts MapLibre's zoom number to the normalised zoom.
 */
export function toNormalisedZoom(engineZoom: number): number {
  return engineZoom - ENGINE_ZOOM_OFFSET;
}
