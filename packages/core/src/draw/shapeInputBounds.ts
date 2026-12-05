// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

import { shortestLongitudeSpan } from "../globe/longitude";
import type { Bounds } from "../ports/geometry";
import type { DrawShapeInput } from "./reducer";
import { shapeRing } from "./shape";

/**
 * The box that holds every shape in `inputs`: each vertex, and the whole
 * of a circle's outline, taking the short way across the antimeridian (so
 * `east` may pass 180). Used to fit the map to what was imported.
 * @returns `undefined` when there is nothing to hold.
 */
export function shapeInputBounds(
  inputs: readonly DrawShapeInput[],
): Bounds | undefined {
  const points = inputs.flatMap((input) =>
    input.kind === "circle"
      ? shapeRing({ ...input, id: "bounds", label: "", done: true })
      : input.vertices,
  );
  const span = shortestLongitudeSpan(points.map((point) => point.lng));
  if (!span) {
    return undefined;
  }
  const lats = points.map((point) => point.lat);
  return {
    south: Math.min(...lats),
    west: span.west,
    north: Math.max(...lats),
    east: span.east,
  };
}
