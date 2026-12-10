// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FakeMessageCatalogue,
  type LegendEntry,
  SAMPLE_ALERT_LAYER,
  SAMPLE_AREA_LAYER,
  SAMPLE_LINE_LAYER,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { featureClass, featureGlyphSpec, legendGlyphSpec } from "./glyphSpec";

const messages = new FakeMessageCatalogue();

describe("featureClass", () => {
  it("gives the words for a point's colour", () => {
    expect(featureClass(SAMPLE_ALERT_LAYER, { level: "Red" }, messages)).toBe(
      "Red alert",
    );
  });

  it("gives the words for a polygon's or line's class", () => {
    expect(featureClass(SAMPLE_AREA_LAYER, { density: 150 }, messages)).toBe(
      "100 to 200 per km²",
    );
    expect(featureClass(SAMPLE_LINE_LAYER, { kind: "side" }, messages)).toBe(
      "Side route",
    );
  });
});

describe("featureGlyphSpec", () => {
  it("gives a point its marker at the style's radius", () => {
    const spec = featureGlyphSpec(
      SAMPLE_ALERT_LAYER,
      { level: "Red" },
      messages,
    );

    expect(spec.kind).toBe("marker");
    if (spec.kind !== "marker") {
      return;
    }
    expect(spec.radius).toBeGreaterThan(0);
    expect(spec.shape).toBeDefined();
    expect(spec.colour).toBeDefined();
  });

  it("draws a point at exactly `radius` when it is given", () => {
    const spec = featureGlyphSpec(
      SAMPLE_ALERT_LAYER,
      { level: "Red" },
      messages,
      {
        radius: 4,
      },
    );

    expect(spec).toMatchObject({ kind: "marker", radius: 4 });
  });

  it("draws a point no larger than `maxRadius`, and no smaller than its own", () => {
    const own = featureGlyphSpec(
      SAMPLE_ALERT_LAYER,
      { level: "Red" },
      messages,
    );
    if (own.kind !== "marker") {
      throw new Error("Expected a marker.");
    }
    const capped = featureGlyphSpec(
      SAMPLE_ALERT_LAYER,
      { level: "Red" },
      messages,
      { maxRadius: own.radius - 1 },
    );
    const roomy = featureGlyphSpec(
      SAMPLE_ALERT_LAYER,
      { level: "Red" },
      messages,
      { maxRadius: own.radius + 10 },
    );

    expect(capped).toMatchObject({ radius: own.radius - 1 });
    expect(roomy).toMatchObject({ radius: own.radius });
  });

  it("prefers `radius` over `maxRadius`", () => {
    const spec = featureGlyphSpec(
      SAMPLE_ALERT_LAYER,
      { level: "Red" },
      messages,
      {
        radius: 9,
        maxRadius: 2,
      },
    );

    expect(spec).toMatchObject({ radius: 9 });
  });

  it("gives an area its fill, pattern, dash and width", () => {
    const spec = featureGlyphSpec(
      SAMPLE_AREA_LAYER,
      { density: 250 },
      messages,
    );

    expect(spec).toMatchObject({
      kind: "shape",
      swatch: "area",
      pattern: "crosshatch",
    });
  });

  it("gives a line its colour and dash", () => {
    const spec = featureGlyphSpec(
      SAMPLE_LINE_LAYER,
      { kind: "side" },
      messages,
    );

    expect(spec).toMatchObject({
      kind: "shape",
      swatch: "line",
      colour: "blue",
      dash: "dashed",
    });
  });
});

describe("legendGlyphSpec", () => {
  const base: LegendEntry = {
    label: "Entry",
    colour: "blue",
    shape: "diamond",
    radius: 6,
  };

  it("gives an entry with no swatch its marker", () => {
    expect(legendGlyphSpec(base)).toEqual({
      kind: "marker",
      shape: "diamond",
      colour: "blue",
      radius: 6,
    });
  });

  it("draws nothing for a words-only entry", () => {
    const { colour: _colour, ...wordsOnly } = base;

    expect(legendGlyphSpec({ ...wordsOnly, swatch: "none" })).toBeNull();
  });

  it("draws a density or marker swatch as a marker, whatever else the entry carries", () => {
    for (const swatch of ["density", "marker"] as const) {
      expect(
        legendGlyphSpec({ ...base, swatch, pattern: "dots", width: 3 }),
      ).toEqual({
        kind: "marker",
        shape: "diamond",
        colour: "blue",
        radius: 6,
      });
    }
  });

  it("gives an area entry its swatch with its pattern, dash and width", () => {
    expect(
      legendGlyphSpec({
        ...base,
        swatch: "area",
        pattern: "dots",
        dash: "dotted",
        width: 2,
      }),
    ).toEqual({
      kind: "shape",
      swatch: "area",
      colour: "blue",
      pattern: "dots",
      dash: "dotted",
      width: 2,
    });
  });

  it("gives a line entry its swatch", () => {
    expect(legendGlyphSpec({ ...base, swatch: "line", width: 4 })).toEqual({
      kind: "shape",
      swatch: "line",
      colour: "blue",
      pattern: undefined,
      dash: undefined,
      width: 4,
    });
  });
});
