// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { booleanPointInPolygon } from "@turf/boolean-point-in-polygon";
import type { Geometry, MultiPolygon, Position } from "geojson";
import { GeometryError } from "./errors";
import { geometryDifference } from "./operations";
import type { GeometryInput } from "./types";
import { isEmptyGeometry, validateGeometry } from "./validate";

type Line = readonly Position[];
type Polygon = readonly Line[];
type Segment = readonly [Position, Position];

/** A geometry taken apart: only one of the three lists is ever filled. */
interface Shape {
  readonly points: readonly Position[];
  readonly lines: readonly Line[];
  readonly polygons: readonly Polygon[];
}

/** How a stretch of a line lies against an area or another line. */
type Stretch = "edge" | "inside" | "outside";

const NOTHING: Shape = { points: [], lines: [], polygons: [] };

function shapeOf(geometry: Geometry): Shape {
  switch (geometry.type) {
    case "Point":
      return { ...NOTHING, points: [geometry.coordinates] };
    case "MultiPoint":
      return { ...NOTHING, points: geometry.coordinates };
    case "LineString":
      return { ...NOTHING, lines: [geometry.coordinates] };
    case "MultiLineString":
      return { ...NOTHING, lines: geometry.coordinates };
    case "Polygon":
      return { ...NOTHING, polygons: [geometry.coordinates] };
    case "MultiPolygon":
      return { ...NOTHING, polygons: geometry.coordinates };
    default:
      throw new GeometryError(
        "unsupported",
        "A geometry collection has no single dimension to compare.",
      );
  }
}

/** The geometry, or `null` for a feature that has none. */
function geometryOf(input: GeometryInput): Geometry | null {
  try {
    return validateGeometry(input);
  } catch (error) {
    if (error instanceof GeometryError && error.kind === "empty") {
      return null;
    }
    throw error;
  }
}

/** Takes out the parts that hold no positions, such as a polygon with no rings. */
function withoutEmptyParts(shape: Shape): Shape {
  return {
    points: shape.points.filter((point) => point.length > 0),
    lines: shape.lines.filter((line) => line.length > 0),
    polygons: shape.polygons
      .map((polygon) => polygon.filter((ring) => ring.length > 0))
      .filter((polygon) => polygon.length > 0),
  };
}

/** The shape of a valid input, or `null` when it holds no position at all. */
function read(input: GeometryInput): Shape | null {
  const geometry = geometryOf(input);
  if (geometry === null || isEmptyGeometry(geometry)) {
    return null;
  }
  const shape = withoutEmptyParts(shapeOf(geometry));
  return dimension(shape) === 0 && shape.points.length === 0 ? null : shape;
}

/** `[west, south, east, north]`. */
type Box = readonly [number, number, number, number];

function positionsOf(shape: Shape): Position[] {
  return [
    ...shape.points,
    ...shape.lines.flat(),
    ...ringsOf(shape.polygons).flat(),
  ];
}

/** The smallest box round a shape, found in one pass so a disjoint pair never costs more than that. */
function boxOf(shape: Shape): Box {
  let box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const position of positionsOf(shape)) {
    const [x, y] = coordinates(position);
    box = [
      Math.min(box[0], x),
      Math.min(box[1], y),
      Math.max(box[2], x),
      Math.max(box[3], y),
    ];
  }
  return box;
}

function boxesOverlap(a: Box, b: Box): boolean {
  return a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
}

function boxHolds(outer: Box, inner: Box): boolean {
  return (
    outer[0] <= inner[0] &&
    outer[1] <= inner[1] &&
    inner[2] <= outer[2] &&
    inner[3] <= outer[3]
  );
}

function dimension(shape: Shape): number {
  if (shape.polygons.length > 0) {
    return 2;
  }
  return shape.lines.length > 0 ? 1 : 0;
}

function coordinates(position: Position): readonly [number, number] {
  return [position[0] as number, position[1] as number];
}

function samePosition(a: Position, b: Position): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

/** Positive when `c` is left of the way from `a` to `b`, negative when right, 0 on the line. */
function orientation(a: Position, b: Position, c: Position): number {
  const [ax, ay] = coordinates(a);
  const [bx, by] = coordinates(b);
  const [cx, cy] = coordinates(c);
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function onSegment(point: Position, [start, end]: Segment): boolean {
  if (orientation(start, end, point) !== 0) {
    return false;
  }
  const [x, y] = coordinates(point);
  const [startX, startY] = coordinates(start);
  const [endX, endY] = coordinates(end);
  return (
    x >= Math.min(startX, endX) &&
    x <= Math.max(startX, endX) &&
    y >= Math.min(startY, endY) &&
    y <= Math.max(startY, endY)
  );
}

function crossesProperly(first: Segment, second: Segment): boolean {
  const [a, b] = first;
  const [c, d] = second;
  return (
    Math.sign(orientation(a, b, c)) * Math.sign(orientation(a, b, d)) < 0 &&
    Math.sign(orientation(c, d, a)) * Math.sign(orientation(c, d, b)) < 0
  );
}

function segmentsMeet(first: Segment, second: Segment): boolean {
  return (
    crossesProperly(first, second) ||
    onSegment(second[0], first) ||
    onSegment(second[1], first) ||
    onSegment(first[0], second) ||
    onSegment(first[1], second)
  );
}

/** The segments of each line, leaving out a pair of equal positions. */
function segmentsOf(lines: readonly Line[]): Segment[] {
  return lines.flatMap((line) =>
    line.slice(1).flatMap((end, index): Segment[] => {
      const start = line[index] as Position;
      return samePosition(start, end) ? [] : [[start, end]];
    }),
  );
}

function ringsOf(polygons: readonly Polygon[]): Line[] {
  return polygons.flat();
}

function areaOf(polygons: readonly Polygon[]): MultiPolygon {
  return { type: "MultiPolygon", coordinates: polygons as Position[][][] };
}

function inArea(
  point: Position,
  polygons: readonly Polygon[],
  ignoreBoundary: boolean,
): boolean {
  return booleanPointInPolygon(point, areaOf(polygons), { ignoreBoundary });
}

function anySegmentsMeet(
  first: readonly Segment[],
  second: readonly Segment[],
): boolean {
  return first.some((a) => second.some((b) => segmentsMeet(a, b)));
}

function pointsIntersect(points: readonly Position[], other: Shape): boolean {
  const segments = segmentsOf(other.lines);
  return points.some(
    (point) =>
      other.points.some((candidate) => samePosition(candidate, point)) ||
      segments.some((segment) => onSegment(point, segment)) ||
      (other.polygons.length > 0 && inArea(point, other.polygons, false)),
  );
}

/** The first position of each line and of each polygon's outer ring. */
function startsOf(shape: Shape): Position[] {
  return [
    ...shape.lines.map((line) => line[0] as Position),
    ...shape.polygons.map((polygon) => (polygon[0] as Line)[0] as Position),
  ];
}

/** Without a boundary crossing, a shape is wholly inside or outside an area, so one position tells. */
function startsInside(shape: Shape, area: Shape): boolean {
  return (
    area.polygons.length > 0 &&
    startsOf(shape).some((point) => inArea(point, area.polygons, false))
  );
}

/** `first` has the lower dimension. */
function orderedIntersect(first: Shape, second: Shape): boolean {
  if (dimension(first) === 0) {
    return pointsIntersect(first.points, second);
  }
  return (
    anySegmentsMeet(
      segmentsOf([...first.lines, ...ringsOf(first.polygons)]),
      segmentsOf([...second.lines, ...ringsOf(second.polygons)]),
    ) ||
    startsInside(first, second) ||
    startsInside(second, first)
  );
}

function intersectShapes(first: Shape, second: Shape): boolean {
  if (!boxesOverlap(boxOf(first), boxOf(second))) {
    return false;
  }
  return dimension(first) <= dimension(second)
    ? orderedIntersect(first, second)
    : orderedIntersect(second, first);
}

/** The position of `point` along `segment`, 0 at its start and 1 at its end. */
function along(segment: Segment, point: Position): number {
  const [startX, startY] = coordinates(segment[0]);
  const [endX, endY] = coordinates(segment[1]);
  const [x, y] = coordinates(point);
  const run = endX - startX;
  const rise = endY - startY;
  return ((x - startX) * run + (y - startY) * rise) / (run * run + rise * rise);
}

/** Where `edge` crosses the inside of `segment`, as a position along it. */
function crossingAlong(segment: Segment, edge: Segment): number[] {
  if (!crossesProperly(segment, edge)) {
    return [];
  }
  const [startX, startY] = coordinates(segment[0]);
  const [endX, endY] = coordinates(segment[1]);
  const [edgeX, edgeY] = coordinates(edge[0]);
  const [edgeEndX, edgeEndY] = coordinates(edge[1]);
  const edgeRun = edgeEndX - edgeX;
  const edgeRise = edgeEndY - edgeY;
  const numerator = (edgeX - startX) * edgeRise - (edgeY - startY) * edgeRun;
  const denominator = (endX - startX) * edgeRise - (endY - startY) * edgeRun;
  return [numerator / denominator];
}

/** Every place along `segment` where an edge starts to touch it, crosses it or stops touching it. */
function splitsOf(segment: Segment, edges: readonly Segment[]): number[] {
  const cuts = edges.flatMap((edge) => [
    ...edge
      .filter((end) => onSegment(end, segment))
      .map((end) => along(segment, end)),
    ...crossingAlong(segment, edge),
  ]);
  return [...new Set([0, 1, ...cuts])].sort((a, b) => a - b);
}

function runsAlong(edge: Segment, segment: Segment): boolean {
  return (
    orientation(edge[0], edge[1], segment[0]) === 0 &&
    orientation(edge[0], edge[1], segment[1]) === 0
  );
}

/** Whether `edge` lies along `segment` from `from` to `to` (positions along the segment). */
function coversStretch(
  edge: Segment,
  segment: Segment,
  from: number,
  to: number,
): boolean {
  // The cuts and the ends of an edge are all measured by `along` on the same
  // segment, so a cut that falls on an end of the edge equals it exactly.
  const ends = [along(segment, edge[0]), along(segment, edge[1])];
  return (
    runsAlong(edge, segment) &&
    Math.min(...ends) <= from &&
    to <= Math.max(...ends)
  );
}

function pointAt(segment: Segment, fraction: number): Position {
  const [startX, startY] = coordinates(segment[0]);
  const [endX, endY] = coordinates(segment[1]);
  return [
    startX + (endX - startX) * fraction,
    startY + (endY - startY) * fraction,
  ];
}

function stretchOf(
  segment: Segment,
  from: number,
  to: number,
  edges: readonly Segment[],
  area: readonly Polygon[],
): Stretch {
  if (edges.some((edge) => coversStretch(edge, segment, from, to))) {
    return "edge";
  }
  if (area.length === 0) {
    return "outside";
  }
  const middle = pointAt(segment, (from + to) / 2);
  return inArea(middle, area, true) ? "inside" : "outside";
}

/** Each stretch of the lines between the places `edges` touch or cross them. */
function stretchesOf(
  lines: readonly Line[],
  edges: readonly Segment[],
  area: readonly Polygon[],
): Stretch[] {
  return segmentsOf(lines).flatMap((segment) => {
    const cuts = splitsOf(segment, edges);
    return cuts
      .slice(1)
      .map((to, index) =>
        stretchOf(segment, cuts[index] as number, to, edges, area),
      );
  });
}

/** The ends that count as a line's boundary: an end shared by an even number of lines does not. */
function isLineBoundary(point: Position, lines: readonly Line[]): boolean {
  const ends = lines
    .filter(
      (line) => !samePosition(line[0] as Position, line.at(-1) as Position),
    )
    .flatMap((line) => [line[0] as Position, line.at(-1) as Position]);
  return ends.filter((end) => samePosition(end, point)).length % 2 === 1;
}

function pointsInLines(
  points: readonly Position[],
  lines: readonly Line[],
): boolean {
  const segments = segmentsOf(lines);
  const lying = points.every((point) =>
    segments.some((segment) => onSegment(point, segment)),
  );
  return lying && points.some((point) => !isLineBoundary(point, lines));
}

function pointsInArea(
  points: readonly Position[],
  area: readonly Polygon[],
): boolean {
  return (
    points.every((point) => inArea(point, area, false)) &&
    points.some((point) => inArea(point, area, true))
  );
}

function linesInLines(lines: readonly Line[], other: readonly Line[]): boolean {
  const stretches = stretchesOf(lines, segmentsOf(other), []);
  return (
    stretches.length > 0 && stretches.every((stretch) => stretch === "edge")
  );
}

function linesInArea(
  lines: readonly Line[],
  area: readonly Polygon[],
): boolean {
  const stretches = stretchesOf(lines, segmentsOf(ringsOf(area)), area);
  return (
    stretches.every((stretch) => stretch !== "outside") &&
    stretches.includes("inside")
  );
}

function polygonsInArea(
  polygons: readonly Polygon[],
  area: readonly Polygon[],
): boolean {
  const outer = areaOf(area);
  return polygons.every(
    (polygon) =>
      geometryDifference(
        { type: "Polygon", coordinates: polygon as Position[][] },
        outer,
      ) === null,
  );
}

function containsShape(outer: Shape, inner: Shape): boolean {
  return (
    boxHolds(boxOf(outer), boxOf(inner)) && containsInsideBox(outer, inner)
  );
}

function containsInsideBox(outer: Shape, inner: Shape): boolean {
  switch (dimension(outer)) {
    case 0:
      return (
        dimension(inner) === 0 &&
        inner.points.every((point) =>
          outer.points.some((candidate) => samePosition(candidate, point)),
        )
      );
    case 1:
      if (dimension(inner) === 0) {
        return pointsInLines(inner.points, outer.lines);
      }
      return dimension(inner) === 1 && linesInLines(inner.lines, outer.lines);
    default:
      if (dimension(inner) === 0) {
        return pointsInArea(inner.points, outer.polygons);
      }
      return dimension(inner) === 1
        ? linesInArea(inner.lines, outer.polygons)
        : polygonsInArea(inner.polygons, outer.polygons);
  }
}

function compare(
  first: GeometryInput,
  second: GeometryInput,
  decide: (a: Shape, b: Shape) => boolean,
): boolean {
  const a = read(first);
  const b = read(second);
  return a !== null && b !== null && decide(a, b);
}

/**
 * Whether two geometries share at least one position: they are not disjoint,
 * in the OGC Simple Features sense. Contact along a boundary, at a corner or
 * at a single point counts, and a point in a polygon's hole does not. The
 * answer is the same either way round. A geometry with no positions (an empty
 * shape, a feature with no geometry, an empty collection) meets nothing.
 *
 * The test is planar and exact on the coordinates as given, so two shapes
 * that touch only within a rounding error may answer either way. Longitude is
 * a flat axis, as in GeoJSON: a line is the straight segment between its
 * positions on that plane, not a great circle, so a line from 170 to -170
 * degrees runs across the whole map and not over the antimeridian. A shape
 * that crosses 180 degrees must be split there first, and its pieces are not
 * joined across it. A polygon that encloses a pole cannot be written, so it
 * cannot be asked about. Heights are ignored.
 *
 * Disjoint bounding boxes answer at once, in time proportional to the number
 * of positions. Otherwise every segment of one shape is compared with every
 * segment of the other, so the time grows with the product of their sizes.
 *
 * @see {@link geometryIntersect} for the shared area itself.
 * @throws `GeometryError` of kind `invalid` for a malformed geometry,
 *   `unsupported` for a geometry collection that holds a position.
 */
export function geometryIntersects(
  first: GeometryInput,
  second: GeometryInput,
): boolean {
  return compare(first, second, intersectShapes);
}

/**
 * Whether `outer` contains `inner`, in the OGC Simple Features sense: no
 * position of `inner` lies outside `outer`, and their interiors share a
 * position. Contact along the boundary alone is not enough, so a point on a
 * polygon's edge, or a line that runs along it, is not contained, while a
 * polygon that shares part of its edge with the polygon around it is. A
 * polygon does not contain the ground inside its holes, and a polygon
 * contains an identical one. A line holds a point on it except at its two ends.
 * A geometry with no positions contains nothing and is contained by nothing.
 *
 * The test is planar, with the same limits as {@link geometryIntersects}
 * (flat longitude, straight lines, split shapes, no rounding allowance). An
 * inner shape outside the bounding box of the outer one answers at once.
 * Otherwise a line is split at every edge it meets, and a polygon in a
 * polygon is checked by {@link geometryDifference}, so the time grows with
 * the product of the sizes of the two shapes, and more for a line in an area.
 *
 * @see {@link geometryWithin} for the same question the other way round.
 * @throws `GeometryError` of kind `invalid` for a malformed geometry,
 *   `unsupported` for a geometry collection that holds a position.
 */
export function geometryContains(
  outer: GeometryInput,
  inner: GeometryInput,
): boolean {
  return compare(outer, inner, containsShape);
}

/**
 * Whether `inner` is within `outer`: the same question as
 * `geometryContains(outer, inner)`, asked from the other side, with the same
 * limits and cost.
 *
 * @see {@link geometryContains}
 * @throws `GeometryError` of kind `invalid` for a malformed geometry,
 *   `unsupported` for a geometry collection that holds a position.
 */
export function geometryWithin(
  inner: GeometryInput,
  outer: GeometryInput,
): boolean {
  return geometryContains(outer, inner);
}
