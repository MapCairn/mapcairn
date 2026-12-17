// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Point, Polygon } from "geojson";
import { describe, expect, it } from "vitest";
import { geometryDifference } from "./difference";
import { GeometryError } from "./errors";
import { PARIS, rectangle } from "./fixtures";
import { geometryArea } from "./queries";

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

const PARIS_POINT: Point = { type: "Point", coordinates: PARIS };

describe("difference", () => {
  it("cuts the second polygon out of the first", () => {
    const result = geometryDifference(
      rectangle(0, 0, 2, 2),
      rectangle(1, 0, 3, 2),
    ) as Polygon;
    expect(geometryArea(result)).toBeCloseTo(
      geometryArea(rectangle(0, 0, 1, 2)),
      -3,
    );
  });

  it("leaves a hole when the second polygon sits inside", () => {
    const result = geometryDifference(
      rectangle(0, 0, 4, 4),
      rectangle(1, 1, 2, 2),
    ) as Polygon;
    expect(result.type).toBe("Polygon");
    expect(result.coordinates).toHaveLength(2);
  });

  it("returns null when nothing is left", () => {
    expect(
      geometryDifference(rectangle(1, 1, 2, 2), rectangle(0, 0, 4, 4)),
    ).toBeNull();
  });

  it("returns the first polygon when they do not meet", () => {
    const first = rectangle(0, 0, 1, 1);
    expect(geometryDifference(first, rectangle(5, 5, 6, 6))).toEqual(first);
  });

  it("refuses empty input and input that is not an area", () => {
    expect(
      kindOf(() =>
        geometryDifference(rectangle(0, 0, 1, 1), {
          type: "Polygon",
          coordinates: [],
        }),
      ),
    ).toBe("empty");
    expect(
      kindOf(() => geometryDifference(PARIS_POINT, rectangle(0, 0, 1, 1))),
    ).toBe("unsupported");
  });
});
