// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { GeometryError } from "../geometry/errors";
import {
  readWktRecovering,
  startsLikeWkt,
  UnsupportedSridError,
  type WktAxisOrder,
} from "../geometry/wkt";
import { shortestLongitudeSpan } from "../globe/longitude";
import type { Bounds, LatLng } from "../ports/geometry";
import type { Message } from "../ports/messages";
import { SHAPES_CSV_HEADER } from "./export";
import { type GpxGeometry, type GpxReading, readGpx } from "./gpx";
import { type KmlGeometry, type KmlReading, readKml } from "./kml";
import type { DrawShapeInput } from "./reducer";
import { shapeRing, validateShape } from "./shape";
import type { DrawIssue } from "./types";

/**
 * The file types the import offers in the picker: GeoJSON, CSV, WKT, GPX and
 * KML, by extension and by media type. KMZ, which is KML in a zip file, is not
 * offered. WKT has no media type of its own, so it is
 * offered by the extensions `.wkt` and `.txt`.
 *
 * @internal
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

/**
 * The most characters a file's text may have for the draw tool to import it
 * (1,000,000). The text is measured in characters (UTF-16 code units), not in
 * bytes, so a file of non-Latin text can be larger than 1 MB on disk. Longer
 * text is refused before it is read.
 *
 * @remarks The name says bytes but the limit counts characters.
 *
 * @internal
 */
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

/**
 * The most shapes one file may hold, counting those that are skipped.
 *
 * @internal
 */
export const MAX_IMPORT_SHAPES = 500;

/**
 * The most points one imported shape may have. A longer shape is skipped.
 *
 * @internal
 */
export const MAX_IMPORT_SHAPE_POINTS = 1_000;

/**
 * The most points one file may hold in all.
 *
 * @internal
 */
export const MAX_IMPORT_POINTS = 10_000;

/**
 * Why a whole file was refused. `drawing-full` is the caller's, when the
 * shapes would take the drawing past `MAX_DRAWING_SHAPES`. More may be added
 * in a minor release, so a reader treats a refusal it does not know as a file
 * that could not be read.
 */
export type ShapeImportRefusal =
  | "drawing-full"
  | "empty"
  | "too-large"
  | "too-deep"
  | "not-recognized"
  | "wkt-unreadable"
  | "gpx-unreadable"
  | "kml-unreadable"
  | "too-many-shapes"
  | "too-many-points";

/**
 * Why one shape in a file was skipped while the rest were imported. More may
 * be added in a minor release, so a reader counts a reason it does not know
 * as a skipped shape.
 */
export type ShapeImportSkip =
  | DrawIssue
  | "out-of-range"
  | "too-many-points"
  | "malformed"
  | "unsupported"
  | "other-srid";

/**
 * What a file held: a refusal of the whole file, or the shapes that can be
 * drawn with a count of those skipped for each reason and of the polygons
 * whose holes were left out. A `wkt-unreadable` refusal, given when not one
 * geometry in WKT text could be used (text in an SRID other than 4326
 * included), also carries the `detail` the WKT reader gave for the first
 * fault: what was wrong, and where, as a message to format.
 */
export type ShapeImport =
  | {
      readonly ok: false;
      readonly kind: ShapeImportRefusal;
      readonly detail?: Message;
    }
  | {
      readonly ok: true;
      readonly shapes: readonly DrawShapeInput[];
      readonly skipped: Readonly<Partial<Record<ShapeImportSkip, number>>>;
      readonly holesDropped: number;
    };

/**
 * Options for {@link parseShapeFile}.
 */
export interface ShapeImportOptions {
  /**
   * The order of the two numbers in each WKT position: `lng-lat` (the
   * default, as the standard has it) or `lat-lng`, which some systems write.
   * GeoJSON and the draw tool's CSV are always longitude then latitude, so
   * this does not touch them.
   */
  readonly wktAxisOrder?: WktAxisOrder;
}

/** The header, compared without case or spaces, of a CSV column of WKT in a file from elsewhere. */
const WKT_COLUMN = "wkt";

/** The headers of a CSV the draw tool writes, or wrote: people keep the files they export. */
const DRAW_TOOL_CSV_HEADERS = [
  SHAPES_CSV_HEADER,
  "id,type,area_m2,length_m,geometry,radius_m,centre_lng,centre_lat",
  "id,type,area_m2,length_m,geometry",
];
/** The members that hold a circle's center: the one the exporter writes, then the one it used to. */
const CIRCLE_CENTER_MEMBERS = ["center", "centre"];

/** A decimal number as `String(number)` writes it, and nothing looser such as `0x10` or an empty cell. */
const DECIMAL = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

const GEOMETRY_TYPES: ReadonlySet<unknown> = new Set([
  "Point",
  "LineString",
  "Polygon",
  "MultiPoint",
  "MultiLineString",
  "MultiPolygon",
  "GeometryCollection",
]);

/** What a file has given so far. Walking stops as soon as `refusal` is set. */
interface Collector {
  readonly shapes: DrawShapeInput[];
  readonly skipped: Partial<Record<ShapeImportSkip, number>>;
  readonly wktAxisOrder: WktAxisOrder;
  holesDropped: number;
  /** Shapes met so far, imported or skipped. */
  count: number;
  /** Positions read so far. */
  points: number;
  refusal: ShapeImportRefusal | null;
  /** The WKT reader's words for a `wkt-unreadable` refusal. */
  detail?: Message;
}

type Candidate = DrawShapeInput | ShapeImportSkip;

type JsonObject = Readonly<Record<string, unknown>>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A key of parsed JSON, read only when it is the object's own, so `__proto__` and inherited names are never followed. */
function field(object: JsonObject, key: string): unknown {
  return Object.hasOwn(object, key) ? object[key] : undefined;
}

function skip(collector: Collector, reason: ShapeImportSkip): void {
  collector.skipped[reason] = (collector.skipped[reason] ?? 0) + 1;
}

/** Adds one shape, or the reason it was skipped, and refuses the file once it holds too many. */
function add(collector: Collector, candidate: Candidate, holes = false): void {
  collector.count += 1;
  if (collector.count > MAX_IMPORT_SHAPES) {
    collector.refusal = "too-many-shapes";
    return;
  }
  if (typeof candidate === "string") {
    skip(collector, candidate);
    return;
  }
  const issue = validateShape({
    ...candidate,
    id: "candidate",
    label: "",
    done: true,
  });
  if (issue !== null) {
    skip(collector, issue);
    return;
  }
  collector.shapes.push(candidate);
  if (holes) {
    collector.holesDropped += 1;
  }
}

/** Counts positions read, and refuses the file once it holds too many. */
function spend(collector: Collector, points: number): boolean {
  collector.points += points;
  if (collector.points > MAX_IMPORT_POINTS) {
    collector.refusal = "too-many-points";
    return false;
  }
  return true;
}

/** A GeoJSON position, `[longitude, latitude]` with any altitude ignored. */
function readPosition(value: unknown): LatLng | ShapeImportSkip {
  if (!Array.isArray(value) || value.length < 2) {
    return "malformed";
  }
  const [lng, lat] = value as unknown[];
  if (
    typeof lng !== "number" ||
    typeof lat !== "number" ||
    !Number.isFinite(lng) ||
    !Number.isFinite(lat)
  ) {
    return "malformed";
  }
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng }
    : "out-of-range";
}

/** The positions of a path, or why it cannot be read. `limit` is the most positions it may list. */
function readPath(
  collector: Collector,
  value: unknown,
  limit: number,
): LatLng[] | ShapeImportSkip {
  if (!Array.isArray(value)) {
    return "malformed";
  }
  if (value.length > limit) {
    return "too-many-points";
  }
  if (!spend(collector, value.length)) {
    return "too-many-points";
  }
  const vertices: LatLng[] = [];
  for (const item of value) {
    const position = readPosition(item);
    if (typeof position === "string") {
      return position;
    }
    vertices.push(position);
  }
  return vertices;
}

function pointShape(collector: Collector, coordinates: unknown): Candidate {
  if (!spend(collector, 1)) {
    return "too-many-points";
  }
  const position = readPosition(coordinates);
  return typeof position === "string"
    ? position
    : { kind: "point", vertices: [position] };
}

function lineShape(collector: Collector, coordinates: unknown): Candidate {
  const vertices = readPath(collector, coordinates, MAX_IMPORT_SHAPE_POINTS);
  return typeof vertices === "string" ? vertices : { kind: "line", vertices };
}

function samePosition(a: LatLng | undefined, b: LatLng | undefined): boolean {
  return (
    a !== undefined && b !== undefined && a.lat === b.lat && a.lng === b.lng
  );
}

/** Adds a polygon from its outer ring, dropping the ring's closing position and any holes. */
function addPolygon(collector: Collector, coordinates: unknown): void {
  if (!Array.isArray(coordinates) || coordinates.length === 0) {
    add(collector, "malformed");
    return;
  }
  // A closed ring repeats its first position, so it may list one more.
  const ring = readPath(collector, coordinates[0], MAX_IMPORT_SHAPE_POINTS + 1);
  if (typeof ring === "string") {
    add(collector, ring);
    return;
  }
  if (ring.length > 1 && samePosition(ring[0], ring.at(-1))) {
    ring.pop();
  }
  if (ring.length > MAX_IMPORT_SHAPE_POINTS) {
    add(collector, "too-many-points");
    return;
  }
  add(collector, { kind: "polygon", vertices: ring }, coordinates.length > 1);
}

/** Adds each part of a Multi geometry as a shape of its own. */
function addParts(
  collector: Collector,
  coordinates: unknown,
  addPart: (part: unknown) => void,
): void {
  if (!Array.isArray(coordinates)) {
    add(collector, "malformed");
    return;
  }
  for (const part of coordinates) {
    if (collector.refusal) {
      return;
    }
    addPart(part);
  }
}

/** Adds the shapes of a geometry. A collection is flattened once; one inside another is skipped. */
function addGeometry(
  collector: Collector,
  geometry: unknown,
  nested: boolean,
): void {
  if (!isObject(geometry)) {
    add(collector, "unsupported");
    return;
  }
  const coordinates = field(geometry, "coordinates");
  switch (field(geometry, "type")) {
    case "Point":
      add(collector, pointShape(collector, coordinates));
      return;
    case "LineString":
      add(collector, lineShape(collector, coordinates));
      return;
    case "Polygon":
      addPolygon(collector, coordinates);
      return;
    case "MultiPoint":
      addParts(collector, coordinates, (part) =>
        add(collector, pointShape(collector, part)),
      );
      return;
    case "MultiLineString":
      addParts(collector, coordinates, (part) =>
        add(collector, lineShape(collector, part)),
      );
      return;
    case "MultiPolygon":
      addParts(collector, coordinates, (part) => addPolygon(collector, part));
      return;
    case "GeometryCollection": {
      const geometries = field(geometry, "geometries");
      if (nested || !Array.isArray(geometries)) {
        add(collector, "unsupported");
        return;
      }
      addParts(collector, geometries, (part) =>
        addGeometry(collector, part, true),
      );
      return;
    }
    default:
      add(collector, "unsupported");
  }
}

/**
 * A circle from the properties the exporter writes, or null when they do not
 * describe one. A radius that is not above zero, as an earlier export wrote
 * for a circle under 5 mm, does not describe one: the shape's own geometry is
 * read instead.
 */
function circleFromProperties(
  collector: Collector,
  properties: unknown,
): DrawShapeInput | null {
  if (!isObject(properties) || field(properties, "type") !== "circle") {
    return null;
  }
  const radius = field(properties, "radius_m");
  const center = readPosition(
    CIRCLE_CENTER_MEMBERS.map((name) => field(properties, name)).find(
      (value) => value !== undefined,
    ),
  );
  if (
    typeof radius !== "number" ||
    !(radius > 0) ||
    !Number.isFinite(radius) ||
    typeof center === "string" ||
    !spend(collector, 1)
  ) {
    return null;
  }
  return { kind: "circle", vertices: [center], radiusMeters: radius };
}

function addFeature(collector: Collector, feature: unknown): void {
  if (!isObject(feature) || field(feature, "type") !== "Feature") {
    add(collector, "unsupported");
    return;
  }
  const circle = circleFromProperties(collector, field(feature, "properties"));
  if (circle) {
    add(collector, circle);
    return;
  }
  addGeometry(collector, field(feature, "geometry"), false);
}

/**
 * Whether JSON text nests brackets deeper than `limit`, found by one pass
 * over the text without parsing it, so no engine is asked to recurse deeply.
 */
function nestsDeeperThan(text: string, limit: number): boolean {
  let depth = 0;
  let inString = false;
  for (let at = 0; at < text.length; at += 1) {
    const char = text[at];
    if (inString) {
      if (char === "\\") {
        at += 1;
      } else if (char === '"') {
        inString = false;
      }
    } else if (char === '"') {
      inString = true;
    } else if (char === "[" || char === "{") {
      depth += 1;
      if (depth > limit) {
        return true;
      }
    } else if (char === "]" || char === "}") {
      depth -= 1;
    }
  }
  return false;
}

/** Parses JSON text within the depth cap, or says why it could not. */
function readJson(text: string): { value: unknown } | "too-deep" | "malformed" {
  if (nestsDeeperThan(text, MAX_IMPORT_DEPTH)) {
    return "too-deep";
  }
  try {
    return { value: JSON.parse(text) };
  } catch {
    return "malformed";
  }
}

/** Adds what a GeoJSON object holds. False when it is not GeoJSON the draw tool can read. */
function addGeoJson(collector: Collector, value: JsonObject): boolean {
  const type = field(value, "type");
  if (type === "FeatureCollection") {
    const features = field(value, "features");
    if (!Array.isArray(features)) {
      return false;
    }
    addParts(collector, features, (feature) => addFeature(collector, feature));
    return true;
  }
  if (type === "Feature") {
    addFeature(collector, value);
    return true;
  }
  if (GEOMETRY_TYPES.has(type)) {
    addGeometry(collector, value, false);
    return true;
  }
  return false;
}

/** One CSV record: its fields, and false in `ok` when a quote was left open or followed by stray text. */
interface CsvRecord {
  readonly fields: readonly string[];
  readonly ok: boolean;
}

/** Where the unquoted text from `from` ends: the next comma, line break or the end. */
function fieldEnd(text: string, from: number): number {
  let at = from;
  while (at < text.length) {
    const char = text[at];
    if (char === "," || char === "\r" || char === "\n") {
      return at;
    }
    at += 1;
  }
  return at;
}

/** Reads a quoted field that starts after its opening quote, with `""` as a quote. */
function readQuoted(
  text: string,
  from: number,
): { value: string; next: number; closed: boolean } {
  let value = "";
  let at = from;
  while (at < text.length) {
    const quote = text.indexOf('"', at);
    if (quote < 0) {
      break;
    }
    value += text.slice(at, quote);
    if (text[quote + 1] !== '"') {
      return { value, next: quote + 1, closed: true };
    }
    value += '"';
    at = quote + 2;
  }
  return { value: value + text.slice(at), next: text.length, closed: false };
}

/** Reads one RFC 4180 record from `from`, and where the next one starts. */
function readRecord(
  text: string,
  from: number,
): { record: CsvRecord; next: number } {
  const fields: string[] = [];
  let ok = true;
  let at = from;
  for (;;) {
    if (text[at] === '"') {
      const quoted = readQuoted(text, at + 1);
      const end = fieldEnd(text, quoted.next);
      ok = ok && quoted.closed && end === quoted.next;
      fields.push(quoted.value);
      at = end;
    } else {
      const end = fieldEnd(text, at);
      fields.push(text.slice(at, end));
      at = end;
    }
    if (text[at] !== ",") {
      break;
    }
    at += 1;
  }
  const lineBreak = text[at] === "\r" && text[at + 1] === "\n" ? 2 : 1;
  return {
    record: { fields, ok },
    next: Math.min(text.length, at + lineBreak),
  };
}

/**
 * A circle from the radius and center cells, or null when they do not hold
 * numbers or the radius is not above zero (see {@link circleFromProperties}).
 */
function circleFromCells(
  collector: Collector,
  radius: string,
  lng: string,
  lat: string,
): DrawShapeInput | null {
  if (
    !DECIMAL.test(radius) ||
    !DECIMAL.test(lng) ||
    !DECIMAL.test(lat) ||
    !(Number(radius) > 0)
  ) {
    return null;
  }
  const center = readPosition([Number(lng), Number(lat)]);
  if (typeof center === "string" || !spend(collector, 1)) {
    return null;
  }
  return { kind: "circle", vertices: [center], radiusMeters: Number(radius) };
}

/** What a CSV of shapes looks like: how many columns a row has, and how a row is read. */
interface CsvLayout {
  readonly columns: number;
  readonly addRow: (collector: Collector, fields: readonly string[]) => void;
}

function addDrawToolRow(collector: Collector, fields: readonly string[]): void {
  const [, type, , , geometry = "", radius = "", lng = "", lat = ""] = fields;
  const circle =
    type === "circle" ? circleFromCells(collector, radius, lng, lat) : null;
  if (circle) {
    add(collector, circle);
    return;
  }
  const json = readJson(geometry);
  if (typeof json === "string") {
    add(collector, "malformed");
    return;
  }
  addGeometry(collector, json.value, false);
}

/** The layout of a CSV the draw tool wrote, from its header, or null when the text is not one. */
function drawToolLayout(text: string): CsvLayout | null {
  for (const header of DRAW_TOOL_CSV_HEADERS) {
    const after = text[header.length];
    if (
      text.startsWith(header) &&
      (after === undefined || after === "\r" || after === "\n")
    ) {
      return { columns: header.split(",").length, addRow: addDrawToolRow };
    }
  }
  return null;
}

/** The layout of a CSV from elsewhere with a column headed `wkt`, or null when the header has none. */
function wktColumnLayout(text: string): CsvLayout | null {
  const { fields, ok } = readRecord(text, 0).record;
  const index = fields.findIndex(
    (name) => name.trim().toLowerCase() === WKT_COLUMN,
  );
  if (!ok || index < 0) {
    return null;
  }
  return {
    columns: fields.length,
    addRow: (collector, row) => {
      addWktReadings(collector, row[index] as string);
    },
  };
}

/** Adds the rows of a CSV of shapes, after its header. A blank line is ignored. */
function addCsv(collector: Collector, text: string, layout: CsvLayout): void {
  let at = readRecord(text, 0).next;
  while (at < text.length && !collector.refusal) {
    const { record, next } = readRecord(text, at);
    at = next;
    if (record.fields.length === 1 && record.fields[0] === "") {
      continue;
    }
    if (!record.ok || record.fields.length !== layout.columns) {
      add(collector, "malformed");
      continue;
    }
    layout.addRow(collector, record.fields);
  }
}

/** Why a cell of WKT could not be read, as the skip that counts its row. */
function skipFor(error: GeometryError): ShapeImportSkip {
  if (error instanceof UnsupportedSridError) {
    return "other-srid";
  }
  return error.kind === "unsupported" ? "unsupported" : "malformed";
}

/** What reading WKT text gave: how many geometries it held, and the first reason a stretch was left out. */
interface WktOutcome {
  readonly geometries: number;
  readonly firstError: GeometryError | undefined;
}

/**
 * Adds the shapes of the WKT text, geometry by geometry. A stretch that cannot
 * be used is skipped and counted, and the geometries after it are still read.
 */
function addWktReadings(collector: Collector, text: string): WktOutcome {
  let geometries = 0;
  let firstError: GeometryError | undefined;
  const readings = readWktRecovering(text, {
    axisOrder: collector.wktAxisOrder,
  });
  for (const reading of readings) {
    if (reading instanceof GeometryError) {
      firstError ??= reading;
      add(collector, skipFor(reading));
    } else {
      geometries += 1;
      addGeometry(collector, reading, false);
    }
    if (collector.refusal) {
      break;
    }
  }
  return { geometries, firstError };
}

function refuse(refusal: ShapeImportRefusal, detail?: Message): ShapeImport {
  return detail === undefined
    ? { ok: false, kind: refusal }
    : { ok: false, kind: refusal, detail };
}

/** Adds what GeoJSON text holds, or says why the whole text is refused. */
function addGeoJsonText(
  collector: Collector,
  body: string,
): ShapeImportRefusal | null {
  const json = readJson(body);
  if (json === "too-deep") {
    return "too-deep";
  }
  // Text that starts with a brace and parses is an object.
  if (
    json === "malformed" ||
    !addGeoJson(collector, json.value as JsonObject)
  ) {
    return "not-recognized";
  }
  return null;
}

/**
 * Adds what WKT text holds, skipping and counting each stretch that cannot be
 * used. It says why the whole text is refused only when not one geometry in it
 * could be read: text that starts with a WKT type or an EWKT `SRID=` prefix
 * is then a damaged WKT file, refused with the reader's own words for its
 * first fault in `collector.detail` (a geometry in another SRID included);
 * any other text is not WKT at all.
 */
function addWktText(
  collector: Collector,
  body: string,
): ShapeImportRefusal | null {
  const { geometries, firstError } = addWktReadings(collector, body);
  if (geometries > 0 || collector.refusal) {
    return null;
  }
  if (!startsLikeWkt(body)) {
    return "not-recognized";
  }
  collector.detail = (firstError as GeometryError).description;
  return "wkt-unreadable";
}

/** Adds what GPX or KML text holds, or says why the whole text is refused. GPX is tried first; text with another root is read as KML. */
function addXmlText(
  collector: Collector,
  body: string,
): ShapeImportRefusal | null {
  const onGeometry = (geometry: GpxGeometry | KmlGeometry): boolean => {
    addGeometry(collector, geometry, false);
    return collector.refusal === null;
  };
  const gpx = readGpx(body, onGeometry);
  if (gpx !== "not-gpx") {
    return refusalFor(gpx, "gpx-unreadable");
  }
  const kml = readKml(body, onGeometry);
  return kml === "not-kml"
    ? "not-recognized"
    : refusalFor(kml, "kml-unreadable");
}

/** The refusal an XML reading ends in: none when the text was read, as far as it was asked to be. */
function refusalFor(
  reading: GpxReading | KmlReading,
  unreadable: ShapeImportRefusal,
): ShapeImportRefusal | null {
  switch (reading) {
    case "too-deep":
      return "too-deep";
    case "not-gpx":
    case "not-kml":
      return "not-recognized";
    case "unreadable":
      return unreadable;
    case "ok":
    case "stopped":
      return null;
  }
}

/**
 * Adds what the text holds, read as the format its start shows: the draw
 * tool's CSV, GeoJSON (it starts with a brace), GPX or KML (it starts with a
 * tag), a CSV with a column of WKT, or else WKT itself. Says why the whole text is refused, if it is.
 */
function addFileBody(
  collector: Collector,
  body: string,
): ShapeImportRefusal | null {
  const drawTool = drawToolLayout(body);
  if (drawTool) {
    addCsv(collector, body, drawTool);
    return null;
  }
  if (body.startsWith("{")) {
    return addGeoJsonText(collector, body);
  }
  if (body.startsWith("<")) {
    return addXmlText(collector, body);
  }
  const wktColumn = wktColumnLayout(body);
  if (wktColumn) {
    addCsv(collector, body, wktColumn);
    return null;
  }
  return addWktText(collector, body);
}

/**
 * Reads the shapes in a GeoJSON file, in Well-Known Text (WKT), in GPX, in KML
 * or in a CSV, ready for the draw reducer's `import` action. Pure and bounded, and never
 * throws: text from a file is hostile until proven otherwise.
 *
 * @remarks The format is told from the content. GeoJSON may be a
 *   `FeatureCollection`, a `Feature` or a bare geometry; Multi geometries
 *   give one shape per part, a `GeometryCollection` is flattened once, and a
 *   polygon keeps its outer ring, its holes left out and counted. A feature
 *   whose properties name a circle with `radius_m` and `center`, as the
 *   exporter writes, is a circle again, and so is a CSV row with
 *   `radius_m`, `center_lng` and `center_lat`; where the radius is not above
 *   zero, as an older export wrote for a circle under 5 mm, the shape is read
 *   from its geometry instead, as a polygon. Every shape must pass the
 *   draw tool's own rules with positions inside the world, or it is skipped
 *   and counted.
 *
 *   WKT may be one geometry or several one after another (one to a line is
 *   usual), each read like its GeoJSON twin, with the order of its two
 *   numbers set by `options.wktAxisOrder`. A geometry that cannot be used
 *   is skipped and counted, and the geometries after it are still read: one
 *   that holds a measure (`M`), a curved type or an EWKT `SRID=` prefix other
 *   than `SRID=4326;` is skipped to its closing bracket (counted as
 *   `unsupported`, or `other-srid`), and damaged text is skipped up to the
 *   next line that starts a geometry (counted as `malformed`). Only WKT text
 *   in which not one geometry could be used is refused whole, as
 *   `wkt-unreadable`, with the reader's own words (and position, where it
 *   has one) for its first fault in `detail`; text that starts with neither a
 *   WKT type nor an `SRID=` prefix is `not-recognized`. A CSV that is not the
 *   draw tool's own is read as WKT when its header has a column named `wkt`
 *   (any case, comma-delimited only), whose cells are read as WKT in the same
 *   way, each stretch of a cell that cannot be used counting as one skip.
 *
 *   GPX (text that starts with a tag; see `readGpx`) gives a point for each
 *   waypoint, a line for each route and a line for each track segment, so a
 *   track of several segments is several lines. It is read by a hand-written
 *   scan, not an XML parser: entities are never expanded and nothing external
 *   is followed, and names, descriptions and extensions are never read. A
 *   route or segment with a position that is not a number is skipped as
 *   `malformed`; a `DOCTYPE` or any other XML is `not-recognized`, and GPX
 *   whose elements are damaged is refused whole as `gpx-unreadable`.
 *
 *   KML (a tag with a `kml` root, tried after GPX; see `readKml`) gives a
 *   point for each Placemark's `Point`, a line for each `LineString` and a
 *   polygon for each `Polygon`, from `Placemark`s anywhere in `Document` and
 *   `Folder`s. A `MultiGeometry` gives one shape per part, nested ones
 *   included. It is read by the same kind of hand-written scan as GPX, so
 *   entities are never expanded and nothing external is followed: a
 *   `NetworkLink`, an `Icon` or any `href` is never read, and names,
 *   descriptions, styles and extended data are never kept. A polygon keeps its
 *   outer boundary, its inner boundaries left out and counted. A Point that
 *   does not have exactly one position, or a position that is not plain
 *   decimal text (an entity, or a space after the comma), is skipped as
 *   `malformed`. A `gx:Track` or `gx:MultiTrack` is skipped and counted once
 *   as `unsupported`. KMZ, which is zipped, is `not-recognized`. KML whose
 *   elements are damaged is refused whole as `kml-unreadable`.
 *
 *   The text is refused whole when it is longer than
 *   {@link MAX_IMPORT_BYTES} characters, nests deeper than
 *   {@link MAX_IMPORT_DEPTH} (JSON measured before parsing, GPX and KML elements as they are walked), or holds more than
 *   {@link MAX_IMPORT_SHAPES} shapes or {@link MAX_IMPORT_POINTS} points; a
 *   shape of more than {@link MAX_IMPORT_SHAPE_POINTS} points is skipped.
 *   Keys are read only when they are an object's own, so a `__proto__` key
 *   is inert. The work is linear in the text, apart from each polygon's
 *   check for crossing edges, which the per-shape cap bounds.
 */
export function parseShapeFile(
  text: string,
  options: ShapeImportOptions = {},
): ShapeImport {
  if (text.length > MAX_IMPORT_BYTES) {
    return refuse("too-large");
  }
  // `\s` covers the byte order mark (U+FEFF) as well as white space.
  const body = text.replace(/^\s+/, "");
  if (body === "") {
    return refuse("empty");
  }
  const collector: Collector = {
    shapes: [],
    skipped: {},
    wktAxisOrder: options.wktAxisOrder ?? "lng-lat",
    holesDropped: 0,
    count: 0,
    points: 0,
    refusal: null,
  };
  const refusal = addFileBody(collector, body) ?? collector.refusal;
  if (refusal) {
    return refuse(refusal, collector.detail);
  }
  return {
    ok: true,
    shapes: collector.shapes,
    skipped: collector.skipped,
    holesDropped: collector.holesDropped,
  };
}

const NUMBER = String.raw`[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?`;

/**
 * How much of the start of a text {@link suggestWktAxisOrder} looks at: 4,096
 * characters, enough for the first geometry's opening and a few lines of
 * leading text, and a bound on the work however large the file is.
 *
 * @internal
 */
export const MAX_AXIS_SCAN_CHARACTERS = 4_096;

/** Two numbers one after the other, read from exactly where the search is set to start. */
const POSITION_AT = new RegExp(`(${NUMBER})\\s+(${NUMBER})`, "y");

/**
 * A WKT geometry type, with an optional dimension letter, up to its opening
 * bracket. Written so that no two parts can match the same characters, which
 * keeps the search linear.
 */
const GEOMETRY_OPEN =
  /\b(?:POINT|LINESTRING|POLYGON|MULTIPOINT|MULTILINESTRING|MULTIPOLYGON|GEOMETRYCOLLECTION)\s*(?:[ZM]{1,2}\s*)?\(/gi;

/**
 * The first two numbers after the opening bracket of a geometry type, which
 * may be followed by more brackets and white space; text such as `Site (1 2)`
 * has no geometry type and so is not a position. Numbers are read as `-33.9`
 * or `-3.39e1`, not as `.5`. Each match of the pattern ends at a bracket and
 * the search goes on from there, so each character is read a fixed number of
 * times and the work is linear in `text`.
 */
function firstWktPosition(text: string): [string, string] | null {
  GEOMETRY_OPEN.lastIndex = 0;
  for (
    let open = GEOMETRY_OPEN.exec(text);
    open !== null;
    open = GEOMETRY_OPEN.exec(text)
  ) {
    let next = GEOMETRY_OPEN.lastIndex;
    while (next < text.length && /[\s(]/.test(text.charAt(next))) {
      next += 1;
    }
    POSITION_AT.lastIndex = next;
    const found = POSITION_AT.exec(text);
    if (found) {
      return [found[1] as string, found[2] as string];
    }
  }
  return null;
}

/** Whether a longitude and a latitude are both inside the world. */
function insideWorld(lng: number, lat: number): boolean {
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

/**
 * The other order of the two, when the first position in WKT text lies outside
 * the world in the order given but inside it in the other, which is the sign of
 * a file written the other way round. The position is the first one after a
 * WKT geometry type (`POINT`, `POLYGON`, `GEOMETRYCOLLECTION` and so on, in any
 * case), so a bracketed pair in other text is not mistaken for one. Null for
 * GeoJSON, text with no such position, a first position that fits the order
 * given, and one that fits neither.
 *
 * @remarks Only the first {@link MAX_AXIS_SCAN_CHARACTERS} characters are
 *   read, and text over {@link MAX_IMPORT_BYTES} gets no suggestion, since
 *   {@link parseShapeFile} would refuse it. The scan is one pass with no
 *   recursion, so the depth limit does not apply to it.
 * @param order - The order the text is being read in.
 *
 * @internal
 */
export function suggestWktAxisOrder(
  text: string,
  order: WktAxisOrder,
): WktAxisOrder | null {
  if (text.length > MAX_IMPORT_BYTES) {
    return null;
  }
  const start = text.slice(0, MAX_AXIS_SCAN_CHARACTERS);
  if (start.trimStart().startsWith("{")) {
    return null;
  }
  const found = firstWktPosition(start);
  if (!found) {
    return null;
  }
  const first = Number(found[0]);
  const second = Number(found[1]);
  const [lng, lat] = order === "lng-lat" ? [first, second] : [second, first];
  if (insideWorld(lng, lat) || !insideWorld(lat, lng)) {
    return null;
  }
  return order === "lng-lat" ? "lat-lng" : "lng-lat";
}

/**
 * The box that holds every shape in `inputs`: each vertex, and the whole
 * of a circle's outline, taking the short way across the antimeridian (so
 * `east` may pass 180). Used to fit the map to what was imported.
 * @returns `undefined` when there is nothing to hold.
 *
 * @internal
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
