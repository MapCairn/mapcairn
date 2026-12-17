// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { difference as turfDifference } from "@turf/difference";
import { featureCollection, feature as turfFeature } from "@turf/helpers";
import type { Feature } from "geojson";
import { GeometryError } from "./errors";
import type { GeometryInput, PolygonalGeometry } from "./types";
import { isEmptyGeometry, validateGeometry } from "./validate";

function toPolygonal(input: GeometryInput): PolygonalGeometry {
  const geometry = validateGeometry(input);
  if (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon") {
    throw new GeometryError(
      "unsupported",
      "This operation works on polygons and multipolygons only.",
    );
  }
  if (isEmptyGeometry(geometry)) {
    throw new GeometryError("empty", "The polygon has no positions.");
  }
  return geometry;
}

function polygonalFeature(
  geometry: PolygonalGeometry,
): Feature<PolygonalGeometry> {
  return turfFeature(geometry);
}

/**
 * The part of `first` that `second` does not cover, or `null` when nothing
 * is left. A `second` inside `first` leaves a hole.
 *
 * @throws `GeometryError` of kind `invalid` for a malformed geometry, `empty` for an
 *   empty polygon, `unsupported` for anything but a `Polygon` or
 *   `MultiPolygon`.
 */
export function geometryDifference(
  first: GeometryInput,
  second: GeometryInput,
): PolygonalGeometry | null {
  const remainder = turfDifference(
    featureCollection([
      polygonalFeature(toPolygonal(first)),
      polygonalFeature(toPolygonal(second)),
    ]),
  );
  return remainder === null ? null : remainder.geometry;
}
