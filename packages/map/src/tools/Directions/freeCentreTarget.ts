// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LatLng, MapAdapter, PixelPoint } from "@mapcairn/core";

/**
 * The pixel "at the map centre" means: the middle of the part of the map the
 * panel leaves free (`covered`), or the middle of the whole map before the
 * chrome has measured, or null before the map has mounted.
 */
export function freeCentrePixel(
  adapter: MapAdapter | null,
  covered: PixelPoint | null,
  centre: LatLng,
): PixelPoint | null {
  return adapter ? (covered ?? adapter.project(centre)) : null;
}

/** The place under `pixel`, or null before the map has mounted or without a pixel. */
export function freeCentrePosition(
  adapter: MapAdapter | null,
  pixel: PixelPoint | null,
): LatLng | null {
  return adapter && pixel ? adapter.unproject(pixel) : null;
}
