// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import * as fc from "fast-check";
import type { Polygon } from "geojson";
import { describe, expect, it } from "vitest";
import { PROPERTY_PARAMETERS } from "../propertyTesting/propertyParameters";
import { rectangle } from "./fixtures";
import {
  geometryContains,
  geometryIntersects,
  geometryWithin,
} from "./predicates";

const MAX_EDGE = 12;
const MIN_SIDE = 1;

interface Box {
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
}

/** A rectangle on whole numbers, so every touch and overlap is exact. */
const box = fc
  .record({
    west: fc.integer({ min: 0, max: MAX_EDGE }),
    south: fc.integer({ min: 0, max: MAX_EDGE }),
    width: fc.integer({ min: MIN_SIDE, max: MAX_EDGE }),
    height: fc.integer({ min: MIN_SIDE, max: MAX_EDGE }),
  })
  .map(
    ({ west, south, width, height }): Box => ({
      west,
      south,
      east: west + width,
      north: south + height,
    }),
  );

function polygonOf({ west, south, east, north }: Box): Polygon {
  return rectangle(west, south, east, north);
}

/** The reference: for rectangles the predicates reduce to comparing the edges. */
function boxesIntersect(a: Box, b: Box): boolean {
  return (
    a.west <= b.east &&
    b.west <= a.east &&
    a.south <= b.north &&
    b.south <= a.north
  );
}

function boxContains(a: Box, b: Box): boolean {
  return (
    a.west <= b.west &&
    a.south <= b.south &&
    b.east <= a.east &&
    b.north <= a.north
  );
}

describe("geometry predicates on rectangles", () => {
  it("agree with comparing the edges", async () => {
    await fc.assert(
      fc.property(box, box, (a, b) => {
        expect(geometryIntersects(polygonOf(a), polygonOf(b))).toBe(
          boxesIntersect(a, b),
        );
        expect(geometryContains(polygonOf(a), polygonOf(b))).toBe(
          boxContains(a, b),
        );
      }),
      PROPERTY_PARAMETERS,
    );
  });

  it("make within the same question as contains the other way round", async () => {
    await fc.assert(
      fc.property(box, box, (a, b) => {
        expect(geometryWithin(polygonOf(a), polygonOf(b))).toBe(
          geometryContains(polygonOf(b), polygonOf(a)),
        );
      }),
      PROPERTY_PARAMETERS,
    );
  });

  it("make intersects symmetric", async () => {
    await fc.assert(
      fc.property(box, box, (a, b) => {
        expect(geometryIntersects(polygonOf(a), polygonOf(b))).toBe(
          geometryIntersects(polygonOf(b), polygonOf(a)),
        );
      }),
      PROPERTY_PARAMETERS,
    );
  });

  it("make anything contained also intersecting", async () => {
    await fc.assert(
      fc.property(box, box, (a, b) => {
        if (geometryContains(polygonOf(a), polygonOf(b))) {
          expect(geometryIntersects(polygonOf(a), polygonOf(b))).toBe(true);
        }
      }),
      PROPERTY_PARAMETERS,
    );
  });
});

describe("geometry predicates on a point and a rectangle", () => {
  const position = fc.record({
    x: fc.integer({ min: 0, max: MAX_EDGE * 2 }),
    y: fc.integer({ min: 0, max: MAX_EDGE * 2 }),
  });

  it("treat the boundary as touching and the inside as contained", async () => {
    await fc.assert(
      fc.property(box, position, (area, { x, y }) => {
        const point = { type: "Point", coordinates: [x, y] } as const;
        const touches =
          x >= area.west &&
          x <= area.east &&
          y >= area.south &&
          y <= area.north;
        const inside =
          x > area.west && x < area.east && y > area.south && y < area.north;
        expect(geometryIntersects(polygonOf(area), point)).toBe(touches);
        expect(geometryContains(polygonOf(area), point)).toBe(inside);
        expect(geometryWithin(point, polygonOf(area))).toBe(inside);
      }),
      PROPERTY_PARAMETERS,
    );
  });
});
