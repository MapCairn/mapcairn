// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

// The limits of an import and the file types it offers sit apart from the
// readers in `import.ts`, which a bundle can then leave out of its first load
// (`shapeInputBounds.ts` is apart for the same reason).

/**
 * The file types the import offers in the picker: GeoJSON, CSV, WKT, GPX and
 * KML, by extension and by media type. KMZ, which is KML in a zip file, is not
 * offered. WKT has no media type of its own, so it is
 * offered by the extensions `.wkt` and `.txt`.
 */
export const SHAPE_FILE_TYPES: readonly string[] = [
  ".geojson",
  ".json",
  ".csv",
  ".wkt",
  ".txt",
  ".gpx",
  ".kml",
  "application/geo+json",
  "application/gpx+xml",
  "application/json",
  "application/vnd.google-earth.kml+xml",
  "text/csv",
];

/** The largest file the draw tool imports: 1 MB. Longer text is refused before it is read. */
export const MAX_IMPORT_BYTES = 1_000_000;

/**
 * How deeply JSON may nest. The deepest GeoJSON the import reads, a
 * MultiPolygon in a GeometryCollection in a FeatureCollection, needs ten
 * levels; 32 leaves room for nested properties and is still a safe depth for
 * any engine.
 *
 * @internal
 */
export const MAX_IMPORT_DEPTH = 32;

/** The most shapes one file may hold, counting those that are skipped. */
export const MAX_IMPORT_SHAPES = 500;

/** The most points one imported shape may have. A longer shape is skipped. */
export const MAX_IMPORT_SHAPE_POINTS = 1_000;

/** The most points one file may hold in all. */
export const MAX_IMPORT_POINTS = 10_000;

/** The most shapes the drawing may hold. An import that would pass it is refused whole. */
export const MAX_DRAWING_SHAPES = 1_000;
