// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { FakeMessageCatalog } from "../fakes/FakeMessageCatalog";
import {
  CIRCLE_EXPORT_STEPS,
  MAX_CIRCLE_RADIUS_METERS,
  measureShape,
  shapeLabel,
  shapeRing,
  validateShape,
} from "./shape";
import type { DrawShape } from "./types";

const p = (lng: number, lat: number) => ({ lat, lng });

function shape(partial: Partial<DrawShape> & Pick<DrawShape, "kind">) {
  return {
    id: "s1",
    label: "Shape 1",
    done: true,
    vertices: [],
    ...partial,
  } satisfies DrawShape;
}

describe("validateShape", () => {
  it("accepts a point", () => {
    expect(
      validateShape(shape({ kind: "point", vertices: [p(2.35, 48.85)] })),
    ).toBeNull();
  });

  it("needs two vertices for a line and rejects a line of one repeated place", () => {
    expect(validateShape(shape({ kind: "line", vertices: [p(1, 1)] }))).toBe(
      "too-few-vertices",
    );
    expect(
      validateShape(shape({ kind: "line", vertices: [p(1, 1), p(1, 1)] })),
    ).toBe("degenerate");
    expect(
      validateShape(shape({ kind: "line", vertices: [p(1, 1), p(2, 2)] })),
    ).toBeNull();
  });

  it("lets a line cross itself", () => {
    expect(
      validateShape(
        shape({
          kind: "line",
          vertices: [p(0, 0), p(2, 2), p(2, 0), p(0, 2)],
        }),
      ),
    ).toBeNull();
  });

  it("needs three vertices for a polygon", () => {
    expect(
      validateShape(shape({ kind: "polygon", vertices: [p(0, 0), p(1, 1)] })),
    ).toBe("too-few-vertices");
  });

  it("rejects a polygon whose edges cross, and one with no area", () => {
    expect(
      validateShape(
        shape({
          kind: "polygon",
          vertices: [p(0, 0), p(2, 2), p(2, 0), p(0, 2)],
        }),
      ),
    ).toBe("self-intersecting");
    expect(
      validateShape(
        shape({ kind: "polygon", vertices: [p(0, 0), p(1, 1), p(2, 2)] }),
      ),
    ).toBe("degenerate");
  });

  it("accepts a triangle", () => {
    expect(
      validateShape(
        shape({ kind: "polygon", vertices: [p(0, 0), p(1, 0), p(0, 1)] }),
      ),
    ).toBeNull();
  });

  it("needs a circle to have a positive radius within the limit", () => {
    const base = { kind: "circle", vertices: [p(2.35, 48.85)] } as const;
    expect(validateShape(shape(base))).toBe("radius-missing");
    expect(validateShape(shape({ ...base, radiusMeters: 0 }))).toBe(
      "degenerate",
    );
    expect(validateShape(shape({ ...base, radiusMeters: 250 }))).toBeNull();
    expect(
      validateShape(
        shape({ ...base, radiusMeters: MAX_CIRCLE_RADIUS_METERS + 1 }),
      ),
    ).toBe("radius-too-large");
  });

  it("rejects non-finite coordinates", () => {
    expect(
      validateShape(shape({ kind: "point", vertices: [p(Number.NaN, 1)] })),
    ).toBe("degenerate");
  });
});

describe("shapeRing", () => {
  it("is the vertices of a polygon", () => {
    const vertices = [p(0, 0), p(1, 0), p(0, 1)];
    expect(shapeRing(shape({ kind: "polygon", vertices }))).toEqual(vertices);
  });

  it("is a ring around a circle, or empty before it has a radius", () => {
    const center = p(36.82, -1.29);
    expect(shapeRing(shape({ kind: "circle", vertices: [center] }))).toEqual(
      [],
    );
    expect(
      shapeRing(
        shape({ kind: "circle", vertices: [center], radiusMeters: 300 }),
      ),
    ).toHaveLength(CIRCLE_EXPORT_STEPS);
  });

  it("is empty for a point or a line", () => {
    expect(
      shapeRing(shape({ kind: "line", vertices: [p(0, 0), p(1, 1)] })),
    ).toEqual([]);
  });
});

describe("measureShape", () => {
  it("measures nothing for a point", () => {
    expect(measureShape(shape({ kind: "point", vertices: [p(1, 1)] }))).toEqual(
      {
        areaSquareMeters: null,
        lengthMeters: null,
      },
    );
  });

  it("measures a line's length, and nothing until it has two vertices", () => {
    expect(
      measureShape(shape({ kind: "line", vertices: [p(2.35, 48.85)] }))
        .lengthMeters,
    ).toBeNull();
    const length = measureShape(
      shape({ kind: "line", vertices: [p(0, 0), p(0, 1)] }),
    ).lengthMeters;
    expect(length).toBeCloseTo(111_195, -2);
  });

  it("measures a polygon's area and perimeter", () => {
    const measure = measureShape(
      shape({
        kind: "polygon",
        vertices: [p(0, 0), p(0.01, 0), p(0.01, 0.01), p(0, 0.01)],
      }),
    );
    expect(measure.areaSquareMeters).toBeGreaterThan(1_200_000);
    expect(measure.areaSquareMeters).toBeLessThan(1_300_000);
    expect(measure.lengthMeters).toBeCloseTo(4 * 1112, -1);
  });

  it("gives a polygon draft of two vertices a length and no area", () => {
    const measure = measureShape(
      shape({
        kind: "polygon",
        done: false,
        vertices: [p(0, 0), p(0, 0.01)],
      }),
    );
    expect(measure.areaSquareMeters).toBeNull();
    expect(measure.lengthMeters).toBeGreaterThan(1000);
  });

  it("measures a circle with the spherical cap area and circumference", () => {
    const measure = measureShape(
      shape({ kind: "circle", vertices: [p(2.35, 48.85)], radiusMeters: 1000 }),
    );
    expect(measure.areaSquareMeters).toBeCloseTo(Math.PI * 1000 ** 2, -3);
    expect(measure.lengthMeters).toBeCloseTo(2 * Math.PI * 1000, 0);
  });

  it("measures a circle with no radius as nothing", () => {
    expect(
      measureShape(shape({ kind: "circle", vertices: [p(0, 0)] })),
    ).toEqual({ areaSquareMeters: null, lengthMeters: null });
  });
});

describe("shapeLabel", () => {
  it("names a shape by its kind and number", () => {
    expect(shapeLabel("polygon", 2)).toBe("Area 2");
    expect(shapeLabel("point", 1)).toBe("Point 1");
    expect(shapeLabel("line", 3)).toBe("Line 3");
    expect(shapeLabel("circle", 4)).toBe("Circle 4");
  });

  it("asks the catalog by key, so another language can name it", () => {
    const catalog = new FakeMessageCatalog({
      language: "af",
      overrides: { "draw.shapeLabel.polygon": "Veelhoek {serial}" },
    });
    expect(shapeLabel("polygon", 2, catalog)).toBe("Veelhoek 2");
    expect(catalog.calls).toEqual([
      { key: "draw.shapeLabel.polygon", params: { serial: 2 } },
    ]);
  });
});

describe("a polygon across the antimeridian", () => {
  const across: DrawShape = {
    id: "a",
    kind: "polygon",
    label: "Area 1",
    done: true,
    vertices: [p(170, 0), p(-170, 0), p(-170, 10), p(170, 10)],
  };

  it("is accepted", () => {
    expect(validateShape(across)).toBeNull();
  });

  it("is accepted with a notch that reaches back over the antimeridian", () => {
    const notched = [
      p(179, 0),
      p(-179, 0),
      p(-179, 3),
      p(179, 3),
      p(-179.5, 1.5),
    ];
    expect(validateShape({ ...across, vertices: notched })).toBeNull();
  });

  it("is refused when its edges cross as they are drawn", () => {
    const crossed = [p(170, 0), p(-170, 10), p(-170, 0), p(170, 10)];
    expect(validateShape({ ...across, vertices: crossed })).toBe(
      "self-intersecting",
    );
  });

  it("is refused when its edges cross as they are drawn and not in plain longitudes", () => {
    const crossed = [p(-179, -15), p(-178, -14), p(178, -18), p(-177, -18)];
    expect(validateShape({ ...across, vertices: crossed })).toBe(
      "self-intersecting",
    );
  });

  it("still accepts a ring around a pole", () => {
    const pole = [p(0, -70), p(90, -71), p(180, -69), p(-90, -70)];
    expect(validateShape({ ...across, vertices: pole })).toBeNull();
  });

  it("still accepts a box around the whole world", () => {
    const world = [p(-180, -80), p(180, -80), p(180, 80), p(-180, 80)];
    expect(validateShape({ ...across, vertices: world })).toBeNull();
  });

  it("measures the short way round, like the same box elsewhere", () => {
    const elsewhere = measureShape({
      ...across,
      vertices: [p(10, 0), p(30, 0), p(30, 10), p(10, 10)],
    });
    const measured = measureShape(across);
    expect(measured.areaSquareMeters).toBeCloseTo(
      elsewhere.areaSquareMeters ?? 0,
      -3,
    );
    expect(measured.lengthMeters).toBeCloseTo(elsewhere.lengthMeters ?? 0, 3);
  });
});
