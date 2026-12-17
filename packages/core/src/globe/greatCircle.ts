// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { DEGREES_TO_RADIANS } from "../numbers/angles";
import type { LatLng } from "../ports/geometry";
import { MAX_MERCATOR_LATITUDE, NORMALISED_TILE_SIZE } from "../zoom/zoom";

/**
 * The furthest, in pixels, a straight piece of a line drawn over a globe may
 * stray from the great circle it stands for. Half a pixel is below what the
 * eye can tell from an anti-aliased curve.
 *
 * @internal
 */
export const GLOBE_CHORD_TOLERANCE_PX = 0.5;

/**
 * The most pieces one segment is cut into. It bounds the work for a very long
 * segment seen close up, where most of it is off the screen anyway. At
 * normalised zoom 13, where the engine has finished blending the globe into a
 * flat map, a half-turn segment needs 908 pieces to stay within
 * {@link GLOBE_CHORD_TOLERANCE_PX}, so the cap never shortens a curve the
 * globe draws.
 *
 * @internal
 */
export const MAX_GREAT_CIRCLE_STEPS = 1024;

/**
 * The radius of the globe on the screen, in pixels, at a normalised zoom and
 * view centre latitude.
 * @remarks MapLibre GL JS 6.17 (`getGlobeRadiusPixels` in
 *   `src/geo/projection/globe_utils.ts`) sizes the globe as
 *   `worldSize / (2π) / planetScaleAtLatitude(centre)`, where
 *   `planetScaleAtLatitude` is the cosine of the centre latitude, clamped at
 *   Mercator's limit, so that a feature at the centre is the same size on the
 *   globe as on the flat map. MapLibre's `worldSize` is `512 * 2 ** zoom` in
 *   its own zoom, which is `256 * 2 ** zoom` in the normalised zoom.
 *
 * @internal
 */
export function globeRadiusPixels(
  normalisedZoom: number,
  centreLatitude: number,
): number {
  const latitude = Math.min(Math.abs(centreLatitude), MAX_MERCATOR_LATITUDE);
  return (
    (NORMALISED_TILE_SIZE * 2 ** normalisedZoom) /
    (2 * Math.PI) /
    Math.cos(latitude * DEGREES_TO_RADIANS)
  );
}

/**
 * The longest arc, in radians, that a straight line on the screen can stand
 * for on a globe of `radiusPixels` while straying at most `tolerancePixels`
 * from it.
 * @remarks A chord across an arc of angle θ on a sphere of radius R is at
 *   most R(1 - cos(θ/2)), about Rθ²/8, from the arc, and projecting it to the
 *   screen never makes that gap larger. So θ = √(8 · tolerance / R).
 *
 * @internal
 */
export function greatCircleStepRadians(
  radiusPixels: number,
  tolerancePixels: number = GLOBE_CHORD_TOLERANCE_PX,
): number {
  return Math.sqrt((8 * tolerancePixels) / radiusPixels);
}

type Vector = readonly [number, number, number];

function toVector(position: LatLng): Vector {
  const lat = position.lat * DEGREES_TO_RADIANS;
  const lng = position.lng * DEGREES_TO_RADIANS;
  return [
    Math.cos(lat) * Math.cos(lng),
    Math.cos(lat) * Math.sin(lng),
    Math.sin(lat),
  ];
}

function toPosition([x, y, z]: Vector): LatLng {
  return {
    lat: Math.atan2(z, Math.hypot(x, y)) / DEGREES_TO_RADIANS,
    lng: Math.atan2(y, x) / DEGREES_TO_RADIANS,
  };
}

/**
 * The angle at the centre of the Earth between two positions, in radians.
 *
 * @internal
 */
export function centralAngle(from: LatLng, to: LatLng): number {
  const [ax, ay, az] = toVector(from);
  const [bx, by, bz] = toVector(to);
  const cross = Math.hypot(
    ay * bz - az * by,
    az * bx - ax * bz,
    ax * by - ay * bx,
  );
  return Math.atan2(cross, ax * bx + ay * by + az * bz);
}

/**
 * The sine of the central angle below which two positions are the same or
 * exactly opposite, where no single great circle joins them.
 */
const MIN_ARC_SINE = 1e-12;

/**
 * The great circle between two positions, set up once so that many positions
 * along it cost no more trigonometry than the position itself.
 *
 * @internal
 */
export interface GreatCircleArc {
  /** The angle at the centre of the Earth between the two positions, in radians. */
  readonly angle: number;
  /** Whether one great circle joins them (false when they are the same or exactly opposite). */
  readonly unique: boolean;
  /**
   * The position a fraction `t` (0 to 1) of the way along. When the arc is
   * not unique it is `from`.
   */
  at(t: number): LatLng;
}

/**
 * Sets up the great circle from `from` to `to`, the short way round.
 *
 * @internal
 */
export function greatCircleArc(from: LatLng, to: LatLng): GreatCircleArc {
  const angle = centralAngle(from, to);
  const sine = Math.sin(angle);
  const unique = sine > MIN_ARC_SINE;
  if (!unique) {
    return { angle, unique, at: () => from };
  }
  const a = toVector(from);
  const b = toVector(to);
  return {
    angle,
    unique,
    at(t) {
      const wa = Math.sin((1 - t) * angle) / sine;
      const wb = Math.sin(t * angle) / sine;
      return toPosition([
        wa * a[0] + wb * b[0],
        wa * a[1] + wb * b[1],
        wa * a[2] + wb * b[2],
      ]);
    },
  };
}

/** Adds to `out` the positions strictly between `from` and `to` that keep them within `maxStepRadians` of each other. */
function appendInteriorPoints(
  out: LatLng[],
  from: LatLng,
  to: LatLng,
  maxStepRadians: number,
): void {
  const arc = greatCircleArc(from, to);
  const steps = Math.min(
    MAX_GREAT_CIRCLE_STEPS,
    Math.ceil(arc.angle / maxStepRadians),
  );
  if (!(steps > 1) || !arc.unique) {
    return;
  }
  for (let step = 1; step < steps; step += 1) {
    out.push(arc.at(step / steps));
  }
}

/**
 * The positions along the great circle from `from` to `to`, both included,
 * no more than `maxStepRadians` apart (and at most
 * {@link MAX_GREAT_CIRCLE_STEPS} pieces). It goes the short way, so a segment
 * from 170 to -170 crosses the antimeridian. Two positions that are the same,
 * or exactly opposite (where no single great circle joins them), come back as
 * they are.
 *
 * @internal
 */
export function greatCirclePoints(
  from: LatLng,
  to: LatLng,
  maxStepRadians: number,
): LatLng[] {
  const points: LatLng[] = [from];
  appendInteriorPoints(points, from, to, maxStepRadians);
  points.push(to);
  return points;
}

/**
 * The position a fraction `t` (0 to 1) of the way along the great circle
 * from `from` to `to`. Two positions that are the same or exactly opposite
 * give `from`.
 *
 * @internal
 */
export function greatCircleInterpolate(
  from: LatLng,
  to: LatLng,
  t: number,
): LatLng {
  return greatCircleArc(from, to).at(t);
}

/**
 * The point halfway along the great circle between two positions.
 *
 * @internal
 */
export function greatCircleMidpoint(from: LatLng, to: LatLng): LatLng {
  const a = toVector(from);
  const b = toVector(to);
  const sum: Vector = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  if (Math.hypot(...sum) < 1e-12) {
    return from;
  }
  return toPosition(sum);
}

/**
 * A path cut into short pieces, and where each given position ended up in it.
 *
 * @internal
 */
export interface DensifiedPath {
  /** The path's positions, including the ones added to follow the great circle. */
  readonly positions: readonly LatLng[];
  /** The index in `positions` of each given position, in order. */
  readonly vertices: readonly number[];
}

/**
 * Cuts every segment of a path into pieces along its great circle (see
 * {@link greatCirclePoints}). A closed path's last segment, back to the
 * first position, is cut too, and its end is not repeated.
 *
 * @internal
 */
export function densifyAlongGreatCircles(
  positions: readonly LatLng[],
  closed: boolean,
  maxStepRadians: number,
): DensifiedPath {
  const out: LatLng[] = [];
  const vertices: number[] = [];
  const count = positions.length;
  positions.forEach((position, index) => {
    vertices.push(out.length);
    out.push(position);
    const next = index + 1 < count ? positions[index + 1] : undefined;
    const end = next ?? (closed && count > 2 ? positions[0] : undefined);
    if (end) {
      appendInteriorPoints(out, position, end, maxStepRadians);
    }
  });
  return { positions: out, vertices };
}
