// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  GeometryError,
  type LayerGeometry,
  MAX_IMPORT_POINTS,
  MAX_IMPORT_SHAPES,
  validateGeometry,
} from "@mapcairn/core";
import { MountMapError } from "./MountMapError";

/** The GeoJSON types an overlay draws: lines and polygons. */
const DRAWN_TYPES: readonly string[] = [
  "LineString",
  "MultiLineString",
  "Polygon",
  "MultiPolygon",
];

function invalid(message: string): never {
  throw new MountMapError("invalid-option", message);
}

/** Throws a `MountMapError` unless `id` is text that is not empty. */
export function assertLayerId(id: unknown): asserts id is string {
  if (typeof id !== "string" || id === "") {
    invalid("id must be text that is not empty.");
  }
}

/** How many positions a drawn geometry holds. */
function positionsOf(geometry: LayerGeometry): number {
  switch (geometry.type) {
    case "Point":
      return 1;
    case "LineString":
      return geometry.coordinates.length;
    case "MultiLineString":
    case "Polygon":
      return geometry.coordinates.reduce((sum, part) => sum + part.length, 0);
    case "MultiPolygon":
      return geometry.coordinates.reduce(
        (sum, polygon) =>
          sum + polygon.reduce((inner, ring) => inner + ring.length, 0),
        0,
      );
  }
}

/** The one geometry of the overlay, checked as GeoJSON and as something an overlay draws. */
function geometryOf(candidate: unknown, name: string): LayerGeometry {
  let geometry: LayerGeometry;
  try {
    geometry = validateGeometry(candidate) as unknown as LayerGeometry;
  } catch (error) {
    return invalid(
      `${name} is not usable: ${error instanceof GeometryError ? error.message : String(error)}`,
    );
  }
  if (!DRAWN_TYPES.includes(geometry.type)) {
    return invalid(
      `${name} is a ${geometry.type}; an overlay draws LineString, MultiLineString, Polygon and MultiPolygon.`,
    );
  }
  if (positionsOf(geometry) === 0) {
    return invalid(`${name} has no positions.`);
  }
  return geometry;
}

/**
 * Checks the shapes a page gave for a temporary overlay and returns a copy of
 * them, so a later change by the page does not move what is drawn. The shapes
 * are the page's input, so each is read as GeoJSON (a longitude from -180 to
 * 180, a latitude from -90 to 90, rings that close), only lines and polygons
 * are taken, and the count is held to what a file may hold for the Draw tool:
 * {@link MAX_IMPORT_SHAPES} shapes and {@link MAX_IMPORT_POINTS} positions in
 * all.
 *
 * @throws MountMapError of kind `invalid-option` naming the first thing wrong.
 */
export function validateOverlay(
  id: unknown,
  overlay: unknown,
): readonly LayerGeometry[] {
  assertLayerId(id);
  const { geometries } = (overlay ?? {}) as { geometries?: unknown };
  if (!Array.isArray(geometries)) {
    return invalid(
      "overlay.geometries must be a list of lines and polygons, such as { geometries: [{ type: 'LineString', coordinates: [[18.4, -33.9], [18.5, -33.8]] }] }.",
    );
  }
  if (geometries.length > MAX_IMPORT_SHAPES) {
    return invalid(
      `overlay.geometries holds ${geometries.length} shapes; an overlay takes at most ${MAX_IMPORT_SHAPES}.`,
    );
  }
  let positions = 0;
  return geometries.map((candidate, index) => {
    const geometry = geometryOf(candidate, `overlay.geometries[${index}]`);
    positions += positionsOf(geometry);
    if (positions > MAX_IMPORT_POINTS) {
      return invalid(
        `overlay.geometries holds more than ${MAX_IMPORT_POINTS} positions; an overlay takes at most that many.`,
      );
    }
    return structuredClone(geometry);
  });
}
