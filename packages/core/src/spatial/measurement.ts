// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { area } from "@turf/area";
import { lineString, polygon } from "@turf/helpers";
import { length } from "@turf/length";
import type { Position } from "geojson";
import { nearestLongitude } from "../globe/longitude";

/**
 * Measures the total length (kilometers) of a line drawn through `positions`,
 * in order.
 * @param positions - Vertices as `[lon, lat]`, e.g. points a user has clicked
 *   while measuring on a map.
 * @returns The summed distance across every segment, or `null` if there are
 *   fewer than two positions to form a segment from.
 */
export function measureLineDistance(
  positions: readonly Position[],
): number | null {
  if (positions.length < 2) {
    return null;
  }

  return length(lineString(positions as Position[]), {
    units: "kilometers",
  });
}

/**
 * Measures the area (square meters) enclosed by `positions`.
 * @param positions - Ring vertices as `[lon, lat]`, e.g. points a user has
 *   clicked while measuring on a map. The ring is closed automatically if
 *   `positions` doesn't already repeat its first point as its last. Each edge
 *   goes the short way round the world; a ring that goes all the way round
 *   encloses the pole it is nearer to.
 * @returns The enclosed area, or `null` if there are fewer than three
 *   positions to form a polygon from.
 */
export function measurePolygonArea(
  positions: readonly Position[],
): number | null {
  if (positions.length < 3) {
    return null;
  }

  const first = positions[0] as Position;
  const last = positions.at(-1) as Position;
  const closed =
    first[0] === last[0] && first[1] === last[1]
      ? positions
      : [...positions, first];
  const ring = ringAsDrawn(closed);
  const start = ring[0] as Position;
  const end = ring.at(-1) as Position;
  if (start[0] === end[0]) {
    return area(polygon([ring]));
  }

  // A ring that ends a whole turn from its start goes round a pole. Which of
  // the two it goes round is not said, so it is the nearer one.
  const latitudes = ring.reduce((sum, [, lat]) => sum + (lat as number), 0);
  const pole = latitudes < 0 ? -POLE_LATITUDE : POLE_LATITUDE;
  return area(
    polygon([
      [...ring, [end[0] as number, pole], [start[0] as number, pole], start],
    ]),
  );
}

/** The latitude of the north pole, in degrees. */
const POLE_LATITUDE = 90;

/** Half and all of the way round, in degrees of longitude. */
const HALF_TURN = 180;
const FULL_TURN = 360;

/** How far an edge along one latitude goes when it spans the whole world, signed, and 0 for any other edge. */
function worldEdge(from: Position, to: Position): number {
  const span = (to[0] as number) - (from[0] as number);
  return Math.abs(span) === FULL_TURN && from[1] === to[1] ? span : 0;
}

/**
 * Whether a closed ring has edges from -180 to 180 that cancel out, as a box
 * around the world has. One such edge alone only names the antimeridian twice.
 */
function crossesWorldBothWays(closed: readonly Position[]): boolean {
  const spans = closed
    .slice(1)
    .map((position, index) => worldEdge(closed[index] as Position, position));
  return (
    spans.some((span) => span !== 0) &&
    spans.reduce((sum, span) => sum + span, 0) === 0
  );
}

/**
 * The closed ring as it lies on the map. Edges from -180 to 180 go round the
 * world only where they cancel out and the ring has no width without them, as
 * a box around the world has none: a ring that has some crosses the
 * antimeridian and names it twice on each edge.
 */
function ringAsDrawn(closed: readonly Position[]): Position[] {
  const short = unwrapRing(closed, false);
  const hasWidth = short.some(([longitude]) => longitude !== short[0]?.[0]);
  return !hasWidth && crossesWorldBothWays(closed)
    ? unwrapRing(closed, true)
    : short;
}

/**
 * The closed ring with each edge taken the short way, so one across the
 * antimeridian (170 to -170) is not measured as going round the world.
 * `keepWorldEdges` leaves the edges that do as they are.
 */
function unwrapRing(
  closed: readonly Position[],
  keepWorldEdges: boolean,
): Position[] {
  let longitude = (closed[0] as Position)[0] as number;
  return closed.map((position, index): Position => {
    const before = closed[index - 1] ?? position;
    const span = (position[0] as number) - (before[0] as number);
    const asWritten =
      Math.abs(span) <= HALF_TURN ||
      (keepWorldEdges && worldEdge(before, position) !== 0);
    longitude += asWritten ? span : nearestLongitude(span, 0);
    return [longitude, ...position.slice(1)];
  });
}
