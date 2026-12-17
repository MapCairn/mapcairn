// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { DEGREES_TO_RADIANS } from "../numbers/angles";
import type { LatLng } from "../ports/geometry";
import {
  centralAngle,
  type DensifiedPath,
  densifyAlongGreatCircles,
  globeRadiusPixels,
  greatCircleInterpolate,
  greatCirclePoints,
  greatCircleStepRadians,
  MAX_GREAT_CIRCLE_STEPS,
} from "./greatCircle";
import { nearestLongitude, unwrapLongitudes } from "./longitude";
import { type MapPlacement, placePath } from "./placement";

/**
 * Straightforward reference versions of the great circle and placement
 * functions, one step at a time with no shared set-up. The shipped versions
 * compute each arc once and fill their arrays in one pass; they must give
 * the very same numbers.
 */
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

function referenceInterpolate(from: LatLng, to: LatLng, t: number): LatLng {
  const angle = centralAngle(from, to);
  const sine = Math.sin(angle);
  if (!(sine > 1e-12)) {
    return from;
  }
  const a = toVector(from);
  const b = toVector(to);
  const wa = Math.sin((1 - t) * angle) / sine;
  const wb = Math.sin(t * angle) / sine;
  const [x, y, z] = [
    wa * a[0] + wb * b[0],
    wa * a[1] + wb * b[1],
    wa * a[2] + wb * b[2],
  ];
  return {
    lat: Math.atan2(z, Math.hypot(x, y)) / DEGREES_TO_RADIANS,
    lng: Math.atan2(y, x) / DEGREES_TO_RADIANS,
  };
}

function referencePoints(
  from: LatLng,
  to: LatLng,
  maxStepRadians: number,
): LatLng[] {
  const angle = centralAngle(from, to);
  const sine = Math.sin(angle);
  const steps = Math.min(
    MAX_GREAT_CIRCLE_STEPS,
    Math.ceil(angle / maxStepRadians),
  );
  if (!(steps > 1) || !(sine > 1e-12)) {
    return [from, to];
  }
  const points: LatLng[] = [from];
  for (let step = 1; step < steps; step += 1) {
    points.push(referenceInterpolate(from, to, step / steps));
  }
  points.push(to);
  return points;
}

function referenceDensify(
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
      out.push(...referencePoints(position, end, maxStepRadians).slice(1, -1));
    }
  });
  return { positions: out, vertices };
}

function referenceHorizonPoint(
  inside: LatLng,
  outside: LatLng,
  isVisible: (position: LatLng) => boolean,
): LatLng {
  let low = 0;
  let high = 1;
  for (let step = 0; step < 12; step += 1) {
    const middle = (low + high) / 2;
    if (isVisible(referenceInterpolate(inside, outside, middle))) {
      low = middle;
    } else {
      high = middle;
    }
  }
  const edge = referenceInterpolate(inside, outside, low);
  return { lat: edge.lat, lng: nearestLongitude(edge.lng, inside.lng) };
}

function referencePlacePath(
  positions: readonly LatLng[],
  closed: boolean,
  placement: MapPlacement,
) {
  const { projection, view } = placement;
  const densified =
    projection === "globe"
      ? referenceDensify(
          positions,
          closed,
          greatCircleStepRadians(globeRadiusPixels(view.zoom, view.center.lat)),
        )
      : { positions, vertices: positions.map((_, index) => index) };
  const unwrapped = unwrapLongitudes(densified.positions, view.center.lng);
  const seen = unwrapped.map((position) => placement.isVisible(position));
  const points: LatLng[] = [];
  const visible: boolean[] = [];
  const moved: number[] = [];
  const count = unwrapped.length;
  unwrapped.forEach((position, index) => {
    moved.push(points.length);
    points.push(position);
    visible.push(seen[index] as boolean);
    let next = -1;
    if (index + 1 < count) {
      next = index + 1;
    } else if (closed) {
      next = 0;
    }
    if (next < 0 || next === index || seen[index] === seen[next]) {
      return;
    }
    const nextPosition = unwrapped[next] as LatLng;
    const [inside, outside] = seen[index]
      ? [position, nextPosition]
      : [nextPosition, position];
    points.push(referenceHorizonPoint(inside, outside, placement.isVisible));
    visible.push(true);
  });
  return {
    pixels: points.map((position) => placement.project(position)),
    visible,
    whole: visible.every(Boolean),
    closed,
    vertices: densified.vertices.map((index) => moved[index] as number),
  };
}

/** A small seeded generator, so a failure repeats. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomPosition(next: () => number): LatLng {
  return { lat: next() * 170 - 85, lng: next() * 360 - 180 };
}

/** A globe-like placement: visible on the half of the sphere facing the centre. */
function globePlacement(centre: LatLng, zoom: number): MapPlacement {
  const facing = toVector(centre);
  return {
    projection: "globe",
    view: { center: centre, zoom },
    project: (position) => ({ x: position.lng * 7, y: -position.lat * 7 }),
    isVisible: (position) => {
      const [x, y, z] = toVector(position);
      return x * facing[0] + y * facing[1] + z * facing[2] > 0;
    },
  };
}

describe("great circle and placement against the reference", () => {
  it("interpolates and cuts a segment into the same positions", () => {
    const next = random(11);
    for (let round = 0; round < 200; round += 1) {
      const from = randomPosition(next);
      const to = randomPosition(next);
      const t = next();
      expect(greatCircleInterpolate(from, to, t)).toEqual(
        referenceInterpolate(from, to, t),
      );
      const step = 0.001 + next() * 0.3;
      expect(greatCirclePoints(from, to, step)).toEqual(
        referencePoints(from, to, step),
      );
    }
  });

  it("densifies open and closed paths to the same positions and vertices", () => {
    const next = random(23);
    for (let round = 0; round < 100; round += 1) {
      const positions = Array.from({ length: 1 + Math.floor(next() * 6) }, () =>
        randomPosition(next),
      );
      const step = 0.005 + next() * 0.4;
      for (const closed of [false, true]) {
        expect(densifyAlongGreatCircles(positions, closed, step)).toEqual(
          referenceDensify(positions, closed, step),
        );
      }
    }
  });

  it("places paths on a globe and on a flat map as the reference does", () => {
    const next = random(37);
    for (let round = 0; round < 150; round += 1) {
      const positions = Array.from({ length: Math.floor(next() * 7) }, () =>
        randomPosition(next),
      );
      const centre = randomPosition(next);
      const zoom = next() * 6;
      const globe = globePlacement(centre, zoom);
      const flat: MapPlacement = { ...globe, projection: "flat" };
      for (const closed of [false, true]) {
        for (const placement of [globe, flat]) {
          expect(placePath(positions, closed, placement)).toEqual(
            referencePlacePath(positions, closed, placement),
          );
        }
      }
    }
  });

  it("matches on the edge cases random input never reaches", () => {
    const here = { lat: 10, lng: 20 };
    const pairs: [LatLng, LatLng][] = [
      [here, { ...here }],
      [here, { lat: -10, lng: -160 }],
      [here, { lat: -10, lng: -159.9999999 }],
      [here, { lat: -9.9999999, lng: -160 }],
      [
        { lat: 0, lng: 179.9999999 },
        { lat: 0, lng: -179.9999999 },
      ],
      [
        { lat: 5, lng: 180 },
        { lat: 5, lng: -180 },
      ],
      [
        { lat: 89.9999999, lng: 0 },
        { lat: 89.9999999, lng: 180 },
      ],
    ];
    for (const [from, to] of pairs) {
      for (const t of [0, 1, 0.5, 1e-9]) {
        expect(greatCircleInterpolate(from, to, t)).toEqual(
          referenceInterpolate(from, to, t),
        );
      }
      for (const step of [0.0001, 0.01, 1]) {
        expect(greatCirclePoints(from, to, step)).toEqual(
          referencePoints(from, to, step),
        );
      }
    }
  });

  it("matches when a segment starts exactly on the visibility boundary", () => {
    const centre = { lat: 0, lng: 0 };
    const placement = globePlacement(centre, 3);
    const path = [
      { lat: 0, lng: 90 },
      { lat: 30, lng: 0 },
      { lat: -20, lng: -90 },
      { lat: 0, lng: 180 },
    ];
    for (const closed of [false, true]) {
      expect(placePath(path, closed, placement)).toEqual(
        referencePlacePath(path, closed, placement),
      );
      expect(placePath([...path].reverse(), closed, placement)).toEqual(
        referencePlacePath([...path].reverse(), closed, placement),
      );
    }
  });
});
