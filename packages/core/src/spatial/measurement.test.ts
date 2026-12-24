// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Position } from "geojson";
import { describe, expect, it } from "vitest";
import { measureLineDistance, measurePolygonArea } from "./measurement";

describe("measureLineDistance", () => {
  it("returns null for fewer than two positions", () => {
    expect(measureLineDistance([])).toBeNull();
    expect(measureLineDistance([[28.0, -26.0]])).toBeNull();
  });

  it("returns the distance in kilometers along a two-point line", () => {
    const positions: Position[] = [
      [28.0, -26.0],
      [28.0, -25.99],
    ];

    expect(measureLineDistance(positions)).toBeCloseTo(1.11, 1);
  });

  it("sums distance across every segment of a multi-point line", () => {
    const positions: Position[] = [
      [28.0, -26.0],
      [28.0, -25.99],
      [28.01, -25.99],
    ];

    const twoSegment = measureLineDistance(positions);
    const oneSegment = measureLineDistance(positions.slice(0, 2));

    expect(twoSegment).toBeGreaterThan(oneSegment);
  });
});

describe("measurePolygonArea", () => {
  it("measures an area across the antimeridian the short way, as it measures one anywhere else", () => {
    const across = measurePolygonArea([
      [170, 0],
      [-170, 0],
      [-170, 10],
      [170, 10],
    ]);
    const elsewhere = measurePolygonArea([
      [10, 0],
      [30, 0],
      [30, 10],
      [10, 10],
    ]);
    // Twenty degrees by ten at the equator: about 2.46 million square kilometers.
    expect(elsewhere).toBeCloseTo(2.460_333_6e12, -7);
    expect(across).toBeCloseTo(elsewhere ?? 0, -3);
  });

  it("returns null for fewer than three positions", () => {
    expect(measurePolygonArea([])).toBeNull();
    expect(
      measurePolygonArea([
        [28.0, -26.0],
        [28.01, -26.0],
      ]),
    ).toBeNull();
  });

  it("returns the area in square meters of a closed ring, without requiring the caller to close it", () => {
    const positions: Position[] = [
      [28.0, -26.0],
      [28.01, -26.0],
      [28.01, -25.99],
      [28.0, -25.99],
    ];

    const area = measurePolygonArea(positions);

    expect(area).toBeGreaterThan(0);
    expect(area).toBeCloseTo(1_111_347, -3);
  });

  it("gives the same area whether or not the caller already closed the ring", () => {
    const open: Position[] = [
      [28.0, -26.0],
      [28.01, -26.0],
      [28.01, -25.99],
      [28.0, -25.99],
    ];
    const closed: Position[] = [...open, open[0] as Position];

    expect(measurePolygonArea(open)).toBeCloseTo(measurePolygonArea(closed), 6);
  });
});

describe("measurePolygonArea of a ring that goes all the way round", () => {
  /** The area between two latitudes on the sphere turf measures on. */
  const band = (south: number, north: number) =>
    2 *
    Math.PI *
    6_378_137 ** 2 *
    (Math.sin((north * Math.PI) / 180) - Math.sin((south * Math.PI) / 180));

  it.each([
    [
      "four corners",
      [
        [-180, -60],
        [180, -60],
        [180, 60],
        [-180, 60],
      ],
    ],
    [
      "positions between the corners",
      [
        [-180, -60],
        [0, -60],
        [180, -60],
        [180, 60],
        [0, 60],
        [-180, 60],
        [-180, -60],
      ],
    ],
  ])("measures a box around the world given by its %s", (_, ring) => {
    expect((measurePolygonArea(ring) ?? 0) / band(-60, 60)).toBeCloseTo(1, 2);
  });

  it("does not take a slanted edge 360 degrees wide as one round the world", () => {
    const ring = [
      [-180, 0],
      [180, 10],
      [180, 20],
      [-180, 10],
    ];
    expect(measurePolygonArea(ring)).toBeLessThan(1);
  });

  it.each([80, -80])(
    "measures the cap around the nearer pole, at %s degrees",
    (lat) => {
      const ring = [0, 90, 180, -90].map((lng) => [lng, lat]);
      expect((measurePolygonArea(ring) ?? 0) / band(80, 90)).toBeCloseTo(1, 2);
    },
  );

  it.each([
    [
      "one edge",
      [
        [179, 0],
        [180, 0],
        [-180, 0],
        [-179, 0],
        [-179, 1],
        [179, 1],
      ],
    ],
    [
      "both edges",
      [
        [179, 0],
        [180, 0],
        [-180, 0],
        [-179, 0],
        [-179, 1],
        [-180, 1],
        [180, 1],
        [179, 1],
      ],
    ],
  ])(
    "keeps a ring that names the antimeridian both ways on %s small",
    (_, ring) => {
      const plain = [
        [0, 0],
        [2, 0],
        [2, 1],
        [0, 1],
      ];
      expect(measurePolygonArea(ring)).toBeCloseTo(
        measurePolygonArea(plain) ?? 0,
        -3,
      );
    },
  );
});
