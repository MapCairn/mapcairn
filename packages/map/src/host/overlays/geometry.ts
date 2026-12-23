// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  MapAdapter,
  MapPlacement,
  MapProjection,
  PixelPoint,
  ViewState,
} from "@mapcairn/core";

/**
 * The on-screen radius, in pixels, of a distance on the ground.
 * @param minimum - The smallest radius returned, so a tiny circle stays visible.
 * @returns `minimum` when the resolution is not a positive number or the
 *   distance is negative or not finite.
 */
export function screenRadiusForMeters(
  meters: number,
  metersPerPixel: number,
  minimum = 0,
): number {
  if (!(metersPerPixel > 0) || !(meters >= 0) || !Number.isFinite(meters)) {
    return minimum;
  }
  return Math.max(minimum, meters / metersPerPixel);
}

/** The part of the map port an overlay needs to place and hide its marks. */
export type OverlayMap = Pick<MapAdapter, "project" | "isVisible">;

/** How overlays place marks on a map of `projection` showing `view`. */
export function overlayPlacement(
  map: OverlayMap,
  view: Pick<ViewState, "center" | "zoom">,
  projection: MapProjection,
): MapPlacement {
  return {
    projection,
    view,
    project: (position) => map.project(position),
    isVisible: (position) => map.isVisible(position),
  };
}

/** Rounds a pixel coordinate to two decimals, to keep SVG attributes short. */
export function roundPixel(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Formats pixels for an SVG `points` attribute. */
export function toSvgPoints(points: readonly PixelPoint[]): string {
  return points
    .map((point) => `${roundPixel(point.x)},${roundPixel(point.y)}`)
    .join(" ");
}
