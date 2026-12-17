// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  Geometry,
  LineString,
  MultiLineString,
  MultiPoint,
  MultiPolygon,
  Point,
  Polygon,
  Position,
} from "geojson";
import { describe, expect, it } from "vitest";
import { GeometryError } from "./errors";
import { asFeature, rectangle } from "./fixtures";
import {
  geometryContains,
  geometryIntersects,
  geometryWithin,
} from "./predicates";

/** The kind of error `run` raises, or `undefined` when it returns. */
function kindOf(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(GeometryError);
    return (error as GeometryError).kind;
  }
  return undefined;
}

function point(x: number, y: number): Point {
  return { type: "Point", coordinates: [x, y] };
}

function line(...positions: Position[]): LineString {
  return { type: "LineString", coordinates: positions };
}

function multiPoint(...positions: Position[]): MultiPoint {
  return { type: "MultiPoint", coordinates: positions };
}

function multiLine(...lines: Position[][]): MultiLineString {
  return { type: "MultiLineString", coordinates: lines };
}

function multiPolygon(...polygons: Polygon[]): MultiPolygon {
  return {
    type: "MultiPolygon",
    coordinates: polygons.map((polygon) => polygon.coordinates),
  };
}

const SQUARE = rectangle(0, 0, 10, 10);

/** A square with a square hole in the middle. */
const HOLEY: Polygon = {
  type: "Polygon",
  coordinates: [
    ...SQUARE.coordinates,
    [
      [4, 4],
      [4, 6],
      [6, 6],
      [6, 4],
      [4, 4],
    ],
  ],
};

/** An L shape: the square with its top right quarter cut away. */
const L_SHAPE: Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [0, 0],
      [10, 0],
      [10, 4],
      [4, 4],
      [4, 10],
      [0, 10],
      [0, 0],
    ],
  ],
};

/** The half of the square above the diagonal, so its long edge is a slope. */
const TRIANGLE: Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [0, 0],
      [10, 10],
      [0, 10],
      [0, 0],
    ],
  ],
};

const TWO_SQUARES = multiPolygon(
  rectangle(0, 0, 2, 2),
  rectangle(8, 8, 10, 10),
);

interface Row {
  readonly name: string;
  readonly a: Geometry;
  readonly b: Geometry;
  /** `a` and `b` share at least one position. */
  readonly intersects: boolean;
  /** `a` contains `b`: none of `b` is outside `a`, and their interiors meet. */
  readonly contains: boolean;
  /** `a` is within `b`. */
  readonly within: boolean;
}

function row(
  name: string,
  a: Geometry,
  b: Geometry,
  [intersects, contains, within]: readonly [boolean, boolean, boolean],
): Row {
  return { name, a, b, intersects, contains, within };
}

/**
 * Each row is read against the OGC Simple Features definitions: `intersects`
 * is "not disjoint", `contains` is "no point of b lies outside a, and the
 * interiors share a point" and `within` is `contains` the other way round. A
 * boundary-only contact is therefore `intersects` and neither of the others.
 */
const TABLE: readonly Row[] = [
  row("a point inside a polygon", SQUARE, point(5, 5), [true, true, false]),
  row("a point on an edge", SQUARE, point(0, 5), [true, false, false]),
  row("a point on a corner", SQUARE, point(0, 0), [true, false, false]),
  row("a point outside", SQUARE, point(20, 20), [false, false, false]),
  row("a point in a hole", HOLEY, point(5, 5), [false, false, false]),
  row("a point on a hole's edge", HOLEY, point(4, 5), [true, false, false]),
  row("a point beside a hole", HOLEY, point(1, 1), [true, true, false]),
  row("a line inside a polygon", SQUARE, line([2, 2], [8, 8]), [
    true,
    true,
    false,
  ]),
  row("a line along an edge", SQUARE, line([0, 2], [0, 8]), [
    true,
    false,
    false,
  ]),
  row("a line leaving a polygon", SQUARE, line([5, 5], [15, 5]), [
    true,
    false,
    false,
  ]),
  row("a line ending on an edge from outside", SQUARE, line([-5, 5], [0, 5]), [
    true,
    false,
    false,
  ]),
  row(
    "a line starting on an edge and running inside",
    SQUARE,
    line([0, 5], [5, 5]),
    [true, true, false],
  ),
  row("a line between two corners", SQUARE, line([0, 0], [10, 10]), [
    true,
    true,
    false,
  ]),
  row("a line that repeats a position", SQUARE, line([2, 2], [2, 2], [8, 8]), [
    true,
    true,
    false,
  ]),
  row("a line outside", SQUARE, line([20, 0], [30, 0]), [false, false, false]),
  row("a line across a hole", HOLEY, line([1, 5], [9, 5]), [
    true,
    false,
    false,
  ]),
  row("a line clear of a hole", HOLEY, line([1, 1], [9, 1]), [
    true,
    true,
    false,
  ]),
  row(
    "a line with both ends inside a concave polygon that leaves it between",
    L_SHAPE,
    line([8, 2], [2, 8]),
    [true, false, false],
  ),
  row("a line along a sloping edge", TRIANGLE, line([2, 2], [8, 8]), [
    true,
    false,
    false,
  ]),
  row("a line inside beside a sloping edge", TRIANGLE, line([2, 3], [8, 9]), [
    true,
    true,
    false,
  ]),
  row("a polygon inside a polygon", SQUARE, rectangle(2, 2, 4, 4), [
    true,
    true,
    false,
  ]),
  row(
    "a polygon inside, sharing a corner and two edges",
    SQUARE,
    rectangle(0, 0, 5, 5),
    [true, true, false],
  ),
  row("polygons sharing an edge", SQUARE, rectangle(10, 0, 20, 10), [
    true,
    false,
    false,
  ]),
  row("polygons sharing a corner", SQUARE, rectangle(10, 10, 20, 20), [
    true,
    false,
    false,
  ]),
  row("overlapping polygons", SQUARE, rectangle(5, 5, 15, 15), [
    true,
    false,
    false,
  ]),
  row("identical polygons", SQUARE, rectangle(0, 0, 10, 10), [
    true,
    true,
    true,
  ]),
  row("disjoint polygons", SQUARE, rectangle(20, 20, 30, 30), [
    false,
    false,
    false,
  ]),
  row("a polygon inside another's hole", HOLEY, rectangle(4.5, 4.5, 5.5, 5.5), [
    false,
    false,
    false,
  ]),
  row("a polygon covering another's hole", HOLEY, rectangle(3, 3, 7, 7), [
    true,
    false,
    false,
  ]),
  row("a polygon the size of another's hole", HOLEY, rectangle(4, 4, 6, 6), [
    true,
    false,
    false,
  ]),
  row("a polygon beside another's hole", HOLEY, rectangle(1, 1, 3, 3), [
    true,
    true,
    false,
  ]),
  row("a polygon with a hole against its filled twin", HOLEY, SQUARE, [
    true,
    false,
    true,
  ]),
  row("a multipolygon inside a polygon", SQUARE, TWO_SQUARES, [
    true,
    true,
    false,
  ]),
  row(
    "a polygon inside one part of a multipolygon",
    TWO_SQUARES,
    rectangle(0.5, 0.5, 1.5, 1.5),
    [true, true, false],
  ),
  row(
    "a polygon spanning both parts of a multipolygon",
    TWO_SQUARES,
    rectangle(1, 1, 9, 9),
    [true, false, false],
  ),
  row("a point between the parts of a multipolygon", TWO_SQUARES, point(5, 5), [
    false,
    false,
    false,
  ]),
  row(
    "a polygon and a multipolygon of that polygon",
    SQUARE,
    multiPolygon(SQUARE),
    [true, true, true],
  ),
  row("two crossing lines", line([0, 0], [10, 10]), line([0, 10], [10, 0]), [
    true,
    false,
    false,
  ]),
  row(
    "two lines meeting at their ends",
    line([0, 0], [5, 5]),
    line([5, 5], [10, 0]),
    [true, false, false],
  ),
  row("a line and a part of it", line([0, 0], [10, 10]), line([2, 2], [4, 4]), [
    true,
    true,
    false,
  ]),
  row(
    "a line and one that only overlaps it",
    line([0, 0], [10, 10]),
    line([5, 5], [15, 15]),
    [true, false, false],
  ),
  row(
    "a bent line and a part spanning its bend",
    line([0, 0], [5, 0], [10, 0]),
    line([2, 0], [8, 0]),
    [true, true, false],
  ),
  row(
    "a multiline and a line across its join",
    multiLine(
      [
        [0, 0],
        [5, 0],
      ],
      [
        [5, 0],
        [10, 0],
      ],
    ),
    line([2, 0], [8, 0]),
    [true, true, false],
  ),
  row("a line and a point in its middle", line([0, 0], [10, 10]), point(5, 5), [
    true,
    true,
    false,
  ]),
  row("a line and a point at its end", line([0, 0], [10, 10]), point(0, 0), [
    true,
    false,
    false,
  ]),
  row("a line and a point off it", line([0, 0], [10, 10]), point(5, 6), [
    false,
    false,
    false,
  ]),
  row(
    "a closed line and a point where it closes",
    line([0, 0], [4, 0], [4, 4], [0, 0]),
    point(0, 0),
    [true, true, false],
  ),
  row("a line and a polygon it lies in", line([2, 2], [8, 8]), SQUARE, [
    true,
    false,
    true,
  ]),
  row("equal points", point(1, 2), point(1, 2), [true, true, true]),
  row("different points", point(1, 2), point(2, 1), [false, false, false]),
  row(
    "a multipoint and a subset of it",
    multiPoint([1, 1], [2, 2], [3, 3]),
    multiPoint([1, 1], [3, 3]),
    [true, true, false],
  ),
  row(
    "a multipoint and a point it lacks",
    multiPoint([1, 1], [2, 2]),
    point(3, 3),
    [false, false, false],
  ),
  row(
    "a multipoint half inside a polygon",
    SQUARE,
    multiPoint([5, 5], [20, 20]),
    [true, false, false],
  ),
  row(
    "a multipoint with one point on the edge and one inside",
    SQUARE,
    multiPoint([0, 5], [5, 5]),
    [true, true, false],
  ),
  row("a multipoint only on the edge", SQUARE, multiPoint([0, 5], [5, 0]), [
    true,
    false,
    false,
  ]),
  row(
    "an empty polygon and a polygon",
    { type: "Polygon", coordinates: [] },
    SQUARE,
    [false, false, false],
  ),
  row(
    "an empty point and a point",
    { type: "Point", coordinates: [] },
    point(1, 1),
    [false, false, false],
  ),
  row(
    "a multipolygon whose only polygon has no rings",
    { type: "MultiPolygon", coordinates: [[]] },
    SQUARE,
    [false, false, false],
  ),
  row(
    "a multipolygon with a ring-less polygon beside a real one",
    { type: "MultiPolygon", coordinates: [[], SQUARE.coordinates] },
    point(5, 5),
    [true, true, false],
  ),
  row(
    "an empty geometry collection and a polygon",
    { type: "GeometryCollection", geometries: [] },
    SQUARE,
    [false, false, false],
  ),
  row(
    "a polygon and a point with heights",
    {
      type: "Polygon",
      coordinates: [
        [
          [0, 0, 5],
          [10, 0, 5],
          [10, 10, 5],
          [0, 10, 5],
          [0, 0, 5],
        ],
      ],
    },
    { type: "Point", coordinates: [5, 5, 100] },
    [true, true, false],
  ),
  row(
    "a multipolygon and a multipolygon inside its parts",
    TWO_SQUARES,
    multiPolygon(rectangle(0.5, 0.5, 1.5, 1.5), rectangle(8.5, 8.5, 9.5, 9.5)),
    [true, true, false],
  ),
  row(
    "a polygon and a multiline inside it",
    SQUARE,
    multiLine(
      [
        [1, 1],
        [2, 2],
      ],
      [
        [3, 3],
        [4, 4],
      ],
    ),
    [true, true, false],
  ),
  row(
    "a polygon and a multiline with one part outside",
    SQUARE,
    multiLine(
      [
        [1, 1],
        [2, 2],
      ],
      [
        [20, 20],
        [30, 30],
      ],
    ),
    [true, false, false],
  ),
  row(
    "a polygon east of the antimeridian and a point just across it",
    rectangle(170, -10, 180, 10),
    point(-180, 0),
    [false, false, false],
  ),
  row(
    "a line from 170 to -170 and a polygon on the short way round",
    line([170, 0], [-170, 0]),
    rectangle(175, -10, 180, 10),
    [false, false, false],
  ),
  row(
    "a line from 170 to -170 and a polygon on the long way round",
    line([170, 0], [-170, 0]),
    rectangle(-10, -10, 10, 10),
    [true, false, false],
  ),
];

describe("geometryIntersects, geometryContains and geometryWithin", () => {
  it.each(TABLE)("$name", ({ a, b, intersects, contains, within }) => {
    expect(geometryIntersects(a, b)).toBe(intersects);
    expect(geometryIntersects(b, a)).toBe(intersects);
    expect(geometryContains(a, b)).toBe(contains);
    expect(geometryWithin(b, a)).toBe(contains);
    expect(geometryWithin(a, b)).toBe(within);
    expect(geometryContains(b, a)).toBe(within);
  });

  it("accepts a feature and ignores its properties", () => {
    expect(geometryContains(asFeature(SQUARE), asFeature(point(5, 5)))).toBe(
      true,
    );
    expect(geometryWithin(asFeature(point(5, 5)), SQUARE)).toBe(true);
    expect(geometryIntersects(SQUARE, asFeature(point(20, 20)))).toBe(false);
  });

  it("treats a feature with no geometry as empty", () => {
    const bare = { type: "Feature", properties: {}, geometry: null } as const;
    expect(geometryIntersects(bare, SQUARE)).toBe(false);
    expect(geometryContains(SQUARE, bare)).toBe(false);
    expect(geometryWithin(bare, SQUARE)).toBe(false);
  });

  it("does not change its input", () => {
    const before = JSON.stringify([HOLEY, TWO_SQUARES]);
    geometryContains(HOLEY, TWO_SQUARES);
    geometryIntersects(HOLEY, TWO_SQUARES);
    expect(JSON.stringify([HOLEY, TWO_SQUARES])).toBe(before);
  });

  it.each([
    ["geometryIntersects", geometryIntersects],
    ["geometryContains", geometryContains],
    ["geometryWithin", geometryWithin],
  ] as const)("%s refuses a malformed geometry", (_name, predicate) => {
    expect(kindOf(() => predicate({ type: "Nope" } as never, SQUARE))).toBe(
      "invalid",
    );
    expect(kindOf(() => predicate(SQUARE, point(Number.NaN, 0)))).toBe(
      "invalid",
    );
  });

  it.each([
    ["geometryIntersects", geometryIntersects],
    ["geometryContains", geometryContains],
    ["geometryWithin", geometryWithin],
  ] as const)("%s refuses a geometry collection", (_name, predicate) => {
    const collection: Geometry = {
      type: "GeometryCollection",
      geometries: [point(1, 1)],
    };
    expect(kindOf(() => predicate(collection, SQUARE))).toBe("unsupported");
    expect(kindOf(() => predicate(SQUARE, collection))).toBe("unsupported");
  });
});
