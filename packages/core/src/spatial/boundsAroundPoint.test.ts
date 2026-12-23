// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { MAX_MERCATOR_LATITUDE } from "../zoom/zoom";
import { boundsAroundPoint } from "./boundsAroundPoint";
import { measureLineDistance } from "./measurement";

function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  return (
    (measureLineDistance([
      [a.lng, a.lat],
      [b.lng, b.lat],
    ]) ?? 0) * 1000
  );
}

describe("boundsAroundPoint", () => {
  it("is a box reaching the radius north, south, east and west of the center", () => {
    const center = { lat: -33.92, lng: 18.42 };
    const box = boundsAroundPoint(center, 1000);
    const north = { lat: box.north, lng: center.lng };
    const south = { lat: box.south, lng: center.lng };
    const east = { lat: center.lat, lng: box.east };
    const west = { lat: center.lat, lng: box.west };
    for (const edge of [north, south, east, west]) {
      expect(distanceMeters(center, edge)).toBeCloseTo(1000, -1);
    }
    expect(box.north + box.south).toBeCloseTo(2 * center.lat, 9);
    expect(box.east + box.west).toBeCloseTo(2 * center.lng, 9);
  });

  it("is wider in degrees of longitude away from the equator", () => {
    const equator = boundsAroundPoint({ lat: 0, lng: 0 }, 5000);
    const north = boundsAroundPoint({ lat: 60, lng: 0 }, 5000);
    expect(north.east - north.west).toBeCloseTo(
      2 * (equator.east - equator.west),
      3,
    );
  });

  it("collapses to the point for no radius, or a radius that is not a number", () => {
    const center = { lat: 10, lng: 20 };
    const point = { south: 10, west: 20, north: 10, east: 20 };
    expect(boundsAroundPoint(center, 0)).toEqual(point);
    expect(boundsAroundPoint(center, -5)).toEqual(point);
    expect(boundsAroundPoint(center, Number.NaN)).toEqual(point);
  });

  it("stays inside the Web Mercator world in latitude and finite near the poles", () => {
    const box = boundsAroundPoint({ lat: 89.9, lng: 179.99 }, 50_000);
    expect(box.north).toBe(MAX_MERCATOR_LATITUDE);
    expect(box.south).toBeLessThan(MAX_MERCATOR_LATITUDE);
    expect(Number.isFinite(box.west)).toBe(true);
    expect(Number.isFinite(box.east)).toBe(true);
  });

  it("stays centered across the antimeridian, with east past 180 rather than clamped", () => {
    const center = { lat: 0, lng: 179.9995 };
    const box = boundsAroundPoint(center, 200);
    expect(box.east).toBeGreaterThan(180);
    expect(box.east + box.west).toBeCloseTo(2 * center.lng, 9);
    expect(distanceMeters(center, { lat: 0, lng: box.east })).toBeCloseTo(
      200,
      0,
    );
    expect(distanceMeters(center, { lat: 0, lng: box.west })).toBeCloseTo(
      200,
      0,
    );
  });

  it("never spans more than the world east to west, however large the radius", () => {
    const box = boundsAroundPoint({ lat: 85, lng: 180 }, 20_000_000);
    expect(box.west).toBe(0);
    expect(box.east).toBe(360);
  });

  it("stays centered across the antimeridian on the western side too", () => {
    const center = { lat: -17, lng: -179.9995 };
    const box = boundsAroundPoint(center, 200);
    expect(box.west).toBeLessThan(-180);
    expect(box.east + box.west).toBeCloseTo(2 * center.lng, 9);
  });
});
