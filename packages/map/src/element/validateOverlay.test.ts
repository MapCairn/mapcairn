// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type LayerGeometry,
  MAX_IMPORT_POINTS,
  MAX_IMPORT_SHAPES,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { MountMapError } from "./MountMapError";
import { assertLayerId, validateOverlay } from "./validateOverlay";

const LINE: LayerGeometry = {
  type: "LineString",
  coordinates: [
    [18.4, -33.9],
    [18.5, -33.8],
  ],
};
const RING = [
  [18.3, -34],
  [18.6, -34],
  [18.6, -33.8],
  [18.3, -34],
] as const;
const AREA: LayerGeometry = { type: "Polygon", coordinates: [RING] };

function refusal(id: unknown, overlay: unknown): string {
  try {
    validateOverlay(id, overlay);
  } catch (error) {
    expect(error).toBeInstanceOf(MountMapError);
    expect((error as MountMapError).kind).toBe("invalid-option");
    return (error as MountMapError).message;
  }
  throw new Error("Expected the overlay to be refused.");
}

describe("assertLayerId", () => {
  it("takes any text that is not empty", () => {
    expect(() => assertLayerId("area")).not.toThrow();
    expect(() => assertLayerId("with spaces: and colons")).not.toThrow();
  });

  it.each([[""], [undefined], [null], [3], [{}]])(
    "refuses %j with a MountMapError",
    (id) => {
      expect(() => assertLayerId(id)).toThrow(MountMapError);
    },
  );
});

describe("validateOverlay", () => {
  it("returns a copy of the lines and polygons, so a later change by the page does not move the overlay", () => {
    const geometries = [LINE, AREA];
    const valid = validateOverlay("edit", { geometries });
    expect(valid).toEqual(geometries);
    expect(valid[0]).not.toBe(LINE);
    expect((valid[0] as typeof LINE).coordinates[0]).not.toBe(
      LINE.coordinates[0],
    );
  });

  it("takes multi lines and multi polygons, and an empty list", () => {
    expect(
      validateOverlay("edit", {
        geometries: [
          { type: "MultiLineString", coordinates: [LINE.coordinates] },
          { type: "MultiPolygon", coordinates: [[RING]] },
        ],
      }),
    ).toHaveLength(2);
    expect(validateOverlay("edit", { geometries: [] })).toEqual([]);
  });

  it("refuses an id that is not text, naming the id", () => {
    expect(refusal("", { geometries: [] })).toMatch(/id/);
  });

  it.each([[undefined], [null], ["x"], [[]], [{}], [{ geometries: "x" }]])(
    "refuses an overlay of %j, saying what it should be",
    (overlay) => {
      expect(refusal("edit", overlay)).toMatch(/geometries/);
    },
  );

  it("refuses a geometry that is not a line or a polygon, naming its place in the list and what it is", () => {
    const message = refusal("edit", {
      geometries: [LINE, { type: "Point", coordinates: [1, 2] }],
    });
    expect(message).toMatch(/geometries\[1\]/);
    expect(message).toMatch(/Point/);
  });

  it("refuses a malformed geometry with the reason, and one with no positions", () => {
    expect(
      refusal("edit", {
        geometries: [{ type: "LineString", coordinates: [[1, 2]] }],
      }),
    ).toMatch(/geometries\[0\].*at least two positions/);
    expect(
      refusal("edit", {
        geometries: [{ type: "LineString", coordinates: [] }],
      }),
    ).toMatch(/geometries\[0\].*no positions/);
  });

  it("refuses a position outside the world, and anything that is not a geometry", () => {
    expect(
      refusal("edit", {
        geometries: [
          {
            type: "LineString",
            coordinates: [
              [0, 0],
              [200, 0],
            ],
          },
        ],
      }),
    ).toMatch(/longitude/);
    expect(refusal("edit", { geometries: [null] })).toMatch(/geometries\[0\]/);
    expect(refusal("edit", { geometries: ["x"] })).toMatch(/geometries\[0\]/);
  });

  it("refuses a feature collection rather than reading its features", () => {
    expect(
      refusal("edit", {
        geometries: [{ type: "FeatureCollection", features: [] }],
      }),
    ).toMatch(/geometries\[0\]/);
  });

  it("refuses more shapes than a file may hold for the Draw tool, and takes exactly that many", () => {
    const many = (count: number) => ({
      geometries: Array.from({ length: count }, () => LINE),
    });
    expect(validateOverlay("edit", many(MAX_IMPORT_SHAPES))).toHaveLength(
      MAX_IMPORT_SHAPES,
    );
    expect(refusal("edit", many(MAX_IMPORT_SHAPES + 1))).toMatch(
      new RegExp(String(MAX_IMPORT_SHAPES)),
    );
  });

  it("refuses more positions in all than a file may hold, and takes exactly that many", () => {
    const longLine = (count: number): LayerGeometry => ({
      type: "LineString",
      coordinates: Array.from({ length: count }, (_, index) => [
        index / MAX_IMPORT_POINTS,
        0,
      ]),
    });
    expect(
      validateOverlay("edit", { geometries: [longLine(MAX_IMPORT_POINTS)] }),
    ).toHaveLength(1);
    expect(
      refusal("edit", {
        geometries: [longLine(MAX_IMPORT_POINTS), LINE],
      }),
    ).toMatch(new RegExp(String(MAX_IMPORT_POINTS)));
  });
});
