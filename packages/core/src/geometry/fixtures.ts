// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Feature, Geometry, Polygon, Position } from "geojson";
import { EARTH_RADIUS_METERS } from "../draw/geo";
import { DEGREES_TO_RADIANS } from "../numbers/angles";

/** Great-circle distance in meters between two `[lng, lat]` positions. */
export function haversine(a: Position, b: Position): number {
  const dLat = ((b[1] as number) - (a[1] as number)) * DEGREES_TO_RADIANS;
  const dLng = ((b[0] as number) - (a[0] as number)) * DEGREES_TO_RADIANS;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a[1] as number) * DEGREES_TO_RADIANS) *
      Math.cos((b[1] as number) * DEGREES_TO_RADIANS) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

/** A closed axis-aligned rectangle as a polygon, corners in degrees. */
export function rectangle(
  west: number,
  south: number,
  east: number,
  north: number,
): Polygon {
  return {
    type: "Polygon",
    coordinates: [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ],
  };
}

/** Wraps a geometry as a feature with a property, to prove properties are ignored. */
export function asFeature(geometry: Geometry): Feature {
  return { type: "Feature", properties: { name: "sample" }, geometry };
}

/** The center of Paris, as `[lng, lat]`. */
export const PARIS: Position = [2.3522, 48.8566];

/** The center of Nairobi, as `[lng, lat]`. */
export const NAIROBI: Position = [36.8219, -1.2921];
