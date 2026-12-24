// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { unwrapLongitudes } from "../globe/longitude";
import { createMessageCatalog } from "../messages/createMessageCatalog";
import { EN_US_CATALOG } from "../messages/en-US";
import type { LatLng } from "../ports/geometry";
import type { MessageCatalog, MessageKey } from "../ports/messages";
import {
  measureLineDistance,
  measurePolygonArea,
} from "../spatial/measurement";
import {
  circleArea,
  circleCircumference,
  circleRing,
  polygonSelfIntersects,
  verticesCollinear,
} from "./geo";
import type { DrawIssue, DrawKind, DrawShape, ShapeMeasure } from "./types";

/**
 * How many positions the ring of a circle has when it is drawn or exported.
 *
 * @internal
 */
export const CIRCLE_EXPORT_STEPS = 72;

/**
 * The most shapes the drawing may hold. The reducer refuses a shape, an import
 * or a load that would pass it, with the `drawing-full` issue.
 *
 * @internal
 */
export const MAX_DRAWING_SHAPES = 1_000;

/**
 * The largest radius a circle may have, in meters (10,000 km).
 *
 * @internal
 */
export const MAX_CIRCLE_RADIUS_METERS = 10_000_000;

const SHAPE_LABEL_KEYS = {
  point: "draw.shapeLabel.point",
  line: "draw.shapeLabel.line",
  polygon: "draw.shapeLabel.polygon",
  circle: "draw.shapeLabel.circle",
} as const satisfies Readonly<Record<DrawKind, MessageKey>>;

/** The shipped English, used where no catalog is given. */
const ENGLISH_LABELS: Pick<MessageCatalog, "t"> = createMessageCatalog(
  "en-US",
  EN_US_CATALOG,
);

/**
 * A name for a shape of `kind`, such as "Polygon 2", in the words of
 * `catalog` (the shipped English when none is given). `serial` counts shapes
 * of that kind from 1.
 */
export function shapeLabel(
  kind: DrawKind,
  serial: number,
  catalog: Pick<MessageCatalog, "t"> = ENGLISH_LABELS,
): string {
  return catalog.t(SHAPE_LABEL_KEYS[kind], { serial });
}

function finite(vertices: readonly LatLng[]): boolean {
  return vertices.every(
    (vertex) => Number.isFinite(vertex.lat) && Number.isFinite(vertex.lng),
  );
}

function positions(vertices: readonly LatLng[]): [number, number][] {
  // The math takes [longitude, latitude], the reverse of LatLng.
  return vertices.map((vertex) => [vertex.lng, vertex.lat]);
}

function validateLine(vertices: readonly LatLng[]): DrawIssue | null {
  if (vertices.length < 2) {
    return "too-few-vertices";
  }
  const [first] = vertices;
  return vertices.every(
    (vertex) => vertex.lat === first?.lat && vertex.lng === first?.lng,
  )
    ? "degenerate"
    : null;
}

function validatePolygon(vertices: readonly LatLng[]): DrawIssue | null {
  if (vertices.length < 3) {
    return "too-few-vertices";
  }
  if (verticesCollinear(vertices)) {
    return "degenerate";
  }
  return edgesCross(vertices) ? "self-intersecting" : null;
}

/** Longitudes further apart than this are drawn the short way, across the antimeridian. */
const HALF_TURN = 180;
const FULL_TURN = 360;

/**
 * Whether a polygon's edges cross or touch as they are drawn, each the short
 * way round. A ring that goes all the way round, as a box of the whole world
 * or a ring about a pole does, has no plane it is simple in, so it is refused
 * only when its edges also cross in plain longitudes.
 */
function edgesCross(vertices: readonly LatLng[]): boolean {
  const first = vertices[0] as LatLng;
  const spans = vertices.map((vertex, index) =>
    Math.abs(
      vertex.lng - (vertices[index - 1] ?? vertices.at(-1) ?? first).lng,
    ),
  );
  if (spans.every((span) => span <= HALF_TURN)) {
    return polygonSelfIntersects(vertices);
  }
  const closed = unwrapLongitudes([...vertices, first], first.lng);
  const goesRound =
    closed.at(-1)?.lng !== first.lng || spans.some((span) => span >= FULL_TURN);
  return (
    polygonSelfIntersects(closed.slice(0, -1)) &&
    (!goesRound || polygonSelfIntersects(vertices))
  );
}

function validateCircle(shape: DrawShape): DrawIssue | null {
  const radius = shape.radiusMeters;
  if (radius === undefined) {
    return "radius-missing";
  }
  if (!Number.isFinite(radius) || radius <= 0) {
    return "degenerate";
  }
  return radius > MAX_CIRCLE_RADIUS_METERS ? "radius-too-large" : null;
}

/**
 * Whether a shape could be finished as it stands, and if not, why.
 * @returns `null` when the shape is valid. A line needs two different
 *   positions, a polygon three that are not on one line and whose edges do
 *   not cross or touch as they are drawn (the short way across the
 *   antimeridian), and a circle a radius above zero and within
 *   {@link MAX_CIRCLE_RADIUS_METERS}. Lines may cross themselves.
 *
 * @internal
 */
export function validateShape(shape: DrawShape): DrawIssue | null {
  if (!finite(shape.vertices) || shape.vertices.length === 0) {
    return "degenerate";
  }
  switch (shape.kind) {
    case "point":
      return null;
    case "line":
      return validateLine(shape.vertices);
    case "polygon":
      return validatePolygon(shape.vertices);
    case "circle":
      return validateCircle(shape);
  }
}

/**
 * The outline of an area shape as an open ring: a polygon's vertices, or the
 * points around a circle. Empty for a point, a line and a circle with no
 * radius yet.
 *
 * @internal
 */
export function shapeRing(shape: DrawShape): LatLng[] {
  if (shape.kind === "polygon") {
    return [...shape.vertices];
  }
  const center = shape.vertices[0];
  if (shape.kind === "circle" && center && shape.radiusMeters !== undefined) {
    return circleRing(center, shape.radiusMeters, CIRCLE_EXPORT_STEPS);
  }
  return [];
}

function lineLength(vertices: readonly LatLng[]): number | null {
  const kilometers = measureLineDistance(positions(vertices));
  return kilometers === null ? null : kilometers * 1000;
}

function polygonMeasure(shape: DrawShape): ShapeMeasure {
  const { vertices } = shape;
  const area = measurePolygonArea(positions(vertices));
  const closed =
    vertices.length >= 3 && vertices[0] ? [...vertices, vertices[0]] : vertices;
  return { areaSquareMeters: area, lengthMeters: lineLength(closed) };
}

function circleMeasure(shape: DrawShape): ShapeMeasure {
  const radius = shape.radiusMeters;
  if (radius === undefined || !(radius > 0)) {
    return { areaSquareMeters: null, lengthMeters: null };
  }
  return {
    areaSquareMeters: circleArea(radius),
    lengthMeters: circleCircumference(radius),
  };
}

/**
 * The measures of a shape along the geodesic (WGS 84, never flat pixels),
 * using the same math as the Measure tool. A polygon draft with fewer than
 * three vertices has a length but no area. A circle's area is that of the
 * spherical cap and its length the circumference, not those of the polygon it
 * is exported as.
 *
 * @internal
 */
export function measureShape(shape: DrawShape): ShapeMeasure {
  switch (shape.kind) {
    case "point":
      return { areaSquareMeters: null, lengthMeters: null };
    case "line":
      return {
        areaSquareMeters: null,
        lengthMeters: lineLength(shape.vertices),
      };
    case "polygon":
      return polygonMeasure(shape);
    case "circle":
      return circleMeasure(shape);
  }
}
