// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { DEFAULT_BASEMAP_BACKGROUND, type PaletteSlot } from "@mapcairn/core";
import {
  compositeOver,
  contrastRatio,
  parseColour,
  tokenValues,
} from "@mapcairn/theme";
import { describe, expect, it } from "vitest";
import {
  hatchPrefix,
  markerGlyphGeometry,
  shapeGlyphGeometry,
} from "./glyphGeometry";

const { edge, halo, edgeWidth, haloWidth } = tokenValues.dataMarker;

describe("hatchPrefix", () => {
  it("makes a page-wide id stem from a unique id, without the colons of a React id that a url(#...) cannot hold", () => {
    expect(hatchPrefix(":r5:")).toBe("mapcairn-hatch-r5");
    expect(hatchPrefix("card-3")).toBe("mapcairn-hatch-card-3");
  });
});

describe("shapeGlyphGeometry", () => {
  it("sizes the swatch and resolves the colour from the palette", () => {
    const geometry = shapeGlyphGeometry({
      swatch: "area",
      colour: "ordinal-3",
    });

    expect(geometry).toMatchObject({
      width: 28,
      height: 16,
      viewBox: "0 0 28 16",
      fill: tokenValues.dataPalette["ordinal-3"],
      edge,
      halo,
      fillOpacity: 0.7,
      box: { x: 1.5, y: 1.5, width: 25, height: 13 },
      line: { x1: 2, x2: 26, y: 8 },
    });
  });

  describe("area ground", () => {
    const defaultBasemap = DEFAULT_BASEMAP_BACKGROUND;
    const { themeValues } = tokenValues;
    const panels = (theme: "light" | "dark") => [
      themeValues[theme].opaque.surface,
      themeValues[theme].opaque.surfaceRaised,
      themeValues[theme].contrastMore.surface,
      compositeOver(
        themeValues[theme].colour.surface,
        theme === "light" ? "#ffffff" : "#000000",
      ),
    ];

    it("is the light land the map draws a fill on, whatever the theme", () => {
      expect(
        shapeGlyphGeometry({ swatch: "area", colour: "blue" }).ground,
      ).toBe(defaultBasemap);
    });

    it("sets the swatch off from a light panel by its edge, and from a dark panel by its ground, at 3:1 or better", () => {
      for (const panel of panels("light")) {
        expect(contrastRatio(edge, panel)).toBeGreaterThanOrEqual(3);
      }
      for (const panel of panels("dark")) {
        expect(contrastRatio(defaultBasemap, panel)).toBeGreaterThanOrEqual(3);
      }
    });

    it("sets every class's blended fill off from the ground or the edge by 3:1 or better", () => {
      for (const [slot, colour] of Object.entries(tokenValues.dataPalette)) {
        const { fill, fillOpacity, ground } = shapeGlyphGeometry({
          swatch: "area",
          colour: slot as PaletteSlot,
        });
        expect(fill, slot).toBe(colour);
        const blended = compositeOver(
          { ...parseColour(fill), a: fillOpacity },
          ground,
        );
        const best = Math.max(
          contrastRatio(blended, ground),
          contrastRatio(blended, edge),
        );
        expect(best, slot).toBeGreaterThanOrEqual(3);
      }
    });
  });

  it("defaults the stroke to 1.5 for an area and 3 for a line, and takes a width as given", () => {
    expect(shapeGlyphGeometry({ swatch: "area", colour: "blue" }).stroke).toBe(
      1.5,
    );
    expect(shapeGlyphGeometry({ swatch: "line", colour: "blue" }).stroke).toBe(
      3,
    );
    expect(
      shapeGlyphGeometry({ swatch: "line", colour: "blue", width: 5 }).stroke,
    ).toBe(5);
  });

  it("caps a wide stroke at 6 and draws the casing 3 wider than the stroke", () => {
    const wide = shapeGlyphGeometry({
      swatch: "line",
      colour: "blue",
      width: 12,
    });
    const narrow = shapeGlyphGeometry({
      swatch: "line",
      colour: "blue",
      width: 2,
    });

    expect(wide.stroke).toBe(6);
    expect(wide.casingStroke).toBe(9);
    expect(narrow.casingStroke).toBe(5);
  });

  it("dashes by the style, and not at all for solid", () => {
    const dash = (value: "solid" | "dashed" | "dotted" | undefined) =>
      shapeGlyphGeometry({ swatch: "line", colour: "blue", dash: value })
        .dashArray;

    expect(dash(undefined)).toBeUndefined();
    expect(dash("solid")).toBeUndefined();
    expect(dash("dashed")).toBe("4 3");
    expect(dash("dotted")).toBe("1 3");
  });

  it("hatches only an area with a pattern other than solid", () => {
    const hatch = (
      swatch: "area" | "line",
      pattern?: "solid" | "stripes" | "crosshatch" | "dots",
    ) => shapeGlyphGeometry({ swatch, colour: "blue", pattern }).hatch;

    expect(hatch("area")).toBeUndefined();
    expect(hatch("area", "solid")).toBeUndefined();
    expect(hatch("line", "stripes")).toBeUndefined();
    expect(hatch("area", "stripes")?.pattern).toBe("stripes");
    expect(hatch("area", "stripes")?.cell).toBe(6);
  });

  it("draws each pattern's marks in the edge ink", () => {
    const marks = (pattern: "stripes" | "crosshatch" | "dots") =>
      shapeGlyphGeometry({ swatch: "area", colour: "blue", pattern }).hatch
        ?.marks;

    expect(marks("stripes")).toEqual({
      kind: "path",
      d: "M-1,1 L1,-1 M0,6 L6,0 M5,7 L7,5",
      stroke: edge,
      strokeWidth: 1,
    });
    expect(marks("crosshatch")).toEqual({
      kind: "path",
      d: "M-1,1 L1,-1 M0,6 L6,0 M5,7 L7,5 M-1,5 L1,7 M0,0 L6,6 M5,-1 L7,1",
      stroke: edge,
      strokeWidth: 0.8,
    });
    expect(marks("dots")).toEqual({
      kind: "dot",
      cx: 3,
      cy: 3,
      r: 1.1,
      fill: edge,
    });
  });
});

describe("markerGlyphGeometry", () => {
  const geometry = (shape: "circle" | "square" | "diamond" | "triangle") =>
    markerGlyphGeometry({ shape, colour: "ordinal-5", radius: 6 });

  it("sizes the picture to hold the edge and halo past the farthest corner", () => {
    const extent = Math.ceil(6 * 1.15 + edgeWidth + haloWidth);

    expect(geometry("circle")).toMatchObject({
      size: extent * 2,
      viewBox: `${-extent} ${-extent} ${extent * 2} ${extent * 2}`,
    });
  });

  it("paints the halo, edge and fill from the tokens and the palette", () => {
    expect(geometry("circle")).toMatchObject({
      halo,
      edge,
      fill: tokenValues.dataPalette["ordinal-5"],
      haloStroke: 2 * (edgeWidth + haloWidth),
      edgeStroke: 2 * edgeWidth,
    });
  });

  it("outlines a circle by its radius", () => {
    expect(geometry("circle").outline).toEqual({ kind: "circle", r: 6 });
  });

  it("outlines a square at 0.86 of the radius from the centre", () => {
    const half = 6 * 0.86;
    expect(geometry("square").outline).toEqual({
      kind: "rect",
      x: -half,
      y: -half,
      width: half * 2,
      height: half * 2,
    });
  });

  it("outlines a diamond with its corners 1.13 of the radius out", () => {
    const d = 6 * 1.13;
    expect(geometry("diamond").outline).toEqual({
      kind: "polygon",
      points: `0,${-d} ${d},0 0,${d} ${-d},0`,
    });
  });

  it("outlines a triangle that points up, nudged down by 0.15 of the radius", () => {
    const side = 6 * 1.1;
    const top = -side * (2 / Math.sqrt(3)) + 6 * 0.15;
    const base = side / Math.sqrt(3) + 6 * 0.15;
    expect(geometry("triangle").outline).toEqual({
      kind: "polygon",
      points: `0,${top} ${side},${base} ${-side},${base}`,
    });
  });
});
