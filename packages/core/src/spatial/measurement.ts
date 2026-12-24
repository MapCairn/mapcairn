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

/** Half of the way round, in degrees of longitude. */
const HALF_TURN = 180;

/**
 * The closed ring as it lies on the map: each edge the short way, so one across
 * the antimeridian (170 to -170) is not measured as going round the world. A
 * ring with no width that way, as a box around the world has none, is taken as
 * it is written.
 */
function ringAsDrawn(closed: readonly Position[]): Position[] {
  let longitude = (closed[0] as Position)[0] as number;
  const short = closed.map((position, index): Position => {
    const span =
      (position[0] as number) - ((closed[index - 1] ?? position)[0] as number);
    longitude += Math.abs(span) > HALF_TURN ? nearestLongitude(span, 0) : span;
    return [longitude, ...position.slice(1)];
  });
  const hasWidth = short.some(([across]) => across !== short[0]?.[0]);
  return hasWidth ? short : [...closed];
}
