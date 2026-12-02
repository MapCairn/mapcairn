// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  DEFAULT_BASEMAP_BACKGROUND,
  type FillPattern,
  type LineDash,
  type MarkerShape,
  type PaletteSlot,
} from "@mapcairn/core";
import { tokenValues } from "@mapcairn/theme";
import { paletteColour } from "./mapFeatures";

const { edge, halo, edgeWidth, haloWidth } = tokenValues.dataMarker;

const SWATCH_WIDTH = 28;
const SWATCH_HEIGHT = 16;

/** The widest stroke the swatch can show; wider strokes are drawn at this width. */
const MAX_STROKE = 6;

/** How much wider than the line its white casing is drawn. */
const CASING_EXTRA = 3;

/**
 * Opacity of an area swatch's fill. A layer sets its own fill opacity and a
 * legend entry does not carry it, so this stands between the map's default
 * (`DEFAULT_FILL_OPACITY`, 0.55) and the 0.65 of the one filled layer the
 * host ships.
 */
const AREA_FILL_OPACITY = 0.7;

/** The side of one hatching cell, in swatch pixels. */
const PATTERN_CELL = 6;

/** How far a shape's corners reach past its radius. */
const SHAPE_REACH = 1.15;

/** The default outline width of an area swatch, in swatch pixels. */
const AREA_STROKE = 1.5;

/** The default width of a line swatch, in swatch pixels. */
const LINE_STROKE = 3;

/** How far an area's box sits in from the swatch's edge, so its outline is not clipped. */
const BOX_INSET = 1.5;

/** How far a line sits in from the swatch's ends. */
const LINE_INSET = 2;

/** A stroke is centred on an outline, so one drawn around it is twice as wide to show this much. */
const STROKE_BOTH_SIDES = 2;

/** The strokes of the stripes and of the crosshatch in one cell, as a path. */
const STRIPES_PATH = "M-1,1 L1,-1 M0,6 L6,0 M5,7 L7,5";
const CROSSHATCH_PATH = `${STRIPES_PATH} M-1,5 L1,7 M0,0 L6,6 M5,-1 L7,1`;
const STRIPES_STROKE = 1;
const CROSSHATCH_STROKE = 0.8;

/** The dot of the dots pattern: centred in the cell. */
const DOT_CENTRE = PATTERN_CELL / 2;
const DOT_RADIUS = 1.1;

/** How a marker shape's size relates to its radius. */
const SQUARE_HALF_SIDE = 0.86;
const DIAMOND_REACH = 1.13;
const TRIANGLE_SIDE = 1.1;
/** An equilateral triangle's apex sits twice as far above its centre as its base sits below it, and the base is the side over this. */
const SQRT_3 = Math.sqrt(3);
/** The triangle is moved down by this part of the radius, so it looks centred. */
const TRIANGLE_NUDGE = 0.15;

/** The dash array of a line style, in swatch pixels. */
const DASH_ARRAY: Readonly<Record<LineDash, string | undefined>> = {
  solid: undefined,
  dashed: "4 3",
  dotted: "1 3",
};

/** What a shape glyph (a polygon or a line) draws. */
export interface ShapeGlyphProps {
  /** An area (a filled box) or a line (a stroke). */
  readonly swatch: "area" | "line";
  readonly colour: PaletteSlot;
  /** Hatching over an area's fill. Defaults to none. */
  readonly pattern?: FillPattern;
  /** Dashing of the outline or line. Defaults to solid. */
  readonly dash?: LineDash;
  /** Outline or line width in pixels. Defaults to 1.5 for an area and 3 for a line. */
  readonly width?: number;
}

/** What a marker glyph draws. */
export interface MarkerGlyphProps {
  /** The marker's shape: circle, square, triangle or diamond. */
  readonly shape: MarkerShape;
  /** The palette slot the marker is filled with. */
  readonly colour: PaletteSlot;
  /** The radius the map draws it at, in CSS pixels. */
  readonly radius: number;
}

/** The marks of one hatching cell: strokes of a path, or one dot. */
export type PatternMarks =
  | {
      readonly kind: "path";
      readonly d: string;
      readonly stroke: string;
      readonly strokeWidth: number;
    }
  | {
      readonly kind: "dot";
      readonly cx: number;
      readonly cy: number;
      readonly r: number;
      readonly fill: string;
    };

/** The hatching over an area's fill. */
export interface Hatch {
  readonly pattern: Exclude<FillPattern, "solid">;
  /** The side of the cell the marks repeat in. */
  readonly cell: number;
  readonly marks: PatternMarks;
}

/** Everything a drawing of a shape glyph needs, as numbers and colours. */
export interface ShapeGlyphGeometry {
  readonly width: number;
  readonly height: number;
  readonly viewBox: string;
  /** The palette colour of the fill or the line. */
  readonly fill: string;
  readonly edge: string;
  readonly halo: string;
  readonly fillOpacity: number;
  /**
   * The land colour of the default light basemap, drawn under an area's fill
   * in both themes so the swatch shows the fill over a light basemap.
   */
  readonly ground: string;
  /** The outline or line width, capped to fit. */
  readonly stroke: number;
  /** The width of a line's white casing. */
  readonly casingStroke: number;
  readonly dashArray: string | undefined;
  /** Set only for an area with a pattern other than solid. */
  readonly hatch: Hatch | undefined;
  /** The box of an area swatch. */
  readonly box: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  /** The stroke of a line swatch. */
  readonly line: {
    readonly x1: number;
    readonly x2: number;
    readonly y: number;
  };
}

/**
 * The start of the `id` of a hatching pattern, from an id that is unique on the
 * page (a React `useId`, or an element's heading id). A colon is dropped,
 * because it breaks a `url(#...)` reference.
 */
export function hatchPrefix(uniqueId: string): string {
  return `mapcairn-hatch-${uniqueId.replaceAll(":", "")}`;
}

function patternMarks(pattern: Exclude<FillPattern, "solid">): PatternMarks {
  switch (pattern) {
    case "stripes":
      return {
        kind: "path",
        d: STRIPES_PATH,
        stroke: edge,
        strokeWidth: STRIPES_STROKE,
      };
    case "crosshatch":
      return {
        kind: "path",
        d: CROSSHATCH_PATH,
        stroke: edge,
        strokeWidth: CROSSHATCH_STROKE,
      };
    case "dots":
      return {
        kind: "dot",
        cx: DOT_CENTRE,
        cy: DOT_CENTRE,
        r: DOT_RADIUS,
        fill: edge,
      };
  }
}

function hatchFor(
  swatch: ShapeGlyphProps["swatch"],
  pattern: FillPattern,
): Hatch | undefined {
  if (swatch !== "area" || pattern === "solid") {
    return undefined;
  }
  return { pattern, cell: PATTERN_CELL, marks: patternMarks(pattern) };
}

/**
 * The numbers and colours of a polygon or line swatch, drawn by the Lit
 * `shapeGlyphTemplate`.
 */
export function shapeGlyphGeometry({
  swatch,
  colour,
  pattern = "solid",
  dash = "solid",
  width,
}: ShapeGlyphProps): ShapeGlyphGeometry {
  const defaultStroke = swatch === "area" ? AREA_STROKE : LINE_STROKE;
  const stroke = Math.min(width ?? defaultStroke, MAX_STROKE);
  return {
    width: SWATCH_WIDTH,
    height: SWATCH_HEIGHT,
    viewBox: `0 0 ${SWATCH_WIDTH} ${SWATCH_HEIGHT}`,
    fill: paletteColour(colour),
    edge,
    halo,
    fillOpacity: AREA_FILL_OPACITY,
    ground: DEFAULT_BASEMAP_BACKGROUND,
    stroke,
    casingStroke: stroke + CASING_EXTRA,
    dashArray: DASH_ARRAY[dash],
    hatch: hatchFor(swatch, pattern),
    box: {
      x: BOX_INSET,
      y: BOX_INSET,
      width: SWATCH_WIDTH - 2 * BOX_INSET,
      height: SWATCH_HEIGHT - 2 * BOX_INSET,
    },
    line: {
      x1: LINE_INSET,
      x2: SWATCH_WIDTH - LINE_INSET,
      y: SWATCH_HEIGHT / 2,
    },
  };
}

/** One shape of radius `r` centred on the origin, as the element that draws it. */
export type MarkerOutline =
  | { readonly kind: "circle"; readonly r: number }
  | {
      readonly kind: "rect";
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    }
  | { readonly kind: "polygon"; readonly points: string };

/** Everything a drawing of a marker glyph needs, as numbers and colours. */
export interface MarkerGlyphGeometry {
  /** The side of the square picture. */
  readonly size: number;
  readonly viewBox: string;
  readonly halo: string;
  readonly edge: string;
  readonly fill: string;
  readonly haloStroke: number;
  readonly edgeStroke: number;
  readonly outline: MarkerOutline;
}

function markerOutline(shape: MarkerShape, r: number): MarkerOutline {
  switch (shape) {
    case "circle":
      return { kind: "circle", r };
    case "square": {
      const half = r * SQUARE_HALF_SIDE;
      return {
        kind: "rect",
        x: -half,
        y: -half,
        width: half * 2,
        height: half * 2,
      };
    }
    case "diamond": {
      const d = r * DIAMOND_REACH;
      return {
        kind: "polygon",
        points: `0,${-d} ${d},0 0,${d} ${-d},0`,
      };
    }
    case "triangle": {
      const side = r * TRIANGLE_SIDE;
      const top = -side * (2 / SQRT_3) + r * TRIANGLE_NUDGE;
      const base = side / SQRT_3 + r * TRIANGLE_NUDGE;
      return {
        kind: "polygon",
        points: `0,${top} ${side},${base} ${-side},${base}`,
      };
    }
  }
}

/**
 * The numbers and colours of a marker swatch, drawn by the Lit
 * `markerGlyphTemplate`. A diamond's and a
 * triangle's corners reach past the radius, so the picture makes room for
 * them, the edge and the halo.
 */
export function markerGlyphGeometry({
  shape,
  colour,
  radius,
}: MarkerGlyphProps): MarkerGlyphGeometry {
  const extent = Math.ceil(radius * SHAPE_REACH + edgeWidth + haloWidth);
  const size = extent * 2;
  return {
    size,
    viewBox: `${-extent} ${-extent} ${size} ${size}`,
    halo,
    edge,
    fill: paletteColour(colour),
    haloStroke: STROKE_BOTH_SIDES * (edgeWidth + haloWidth),
    edgeStroke: STROKE_BOTH_SIDES * edgeWidth,
    outline: markerOutline(shape, radius),
  };
}
