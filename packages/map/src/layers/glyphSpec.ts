// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  evaluatePointStyle,
  evaluateShapeStyle,
  type FeedLayerDefinition,
  type FieldValue,
  isShapeStyle,
  type LegendEntry,
  type MessageCatalogue,
  resolveText,
} from "@mapcairn/core";
import type { MarkerGlyphProps, ShapeGlyphProps } from "./glyphGeometry";

/**
 * The words for the class a feature falls in, such as `Orange alert` or
 * `10 to 99`, written in `catalogue`'s language.
 */
export function featureClass(
  definition: FeedLayerDefinition,
  fields: Readonly<Record<string, FieldValue>>,
  catalogue: MessageCatalogue,
): string {
  const { style } = definition;
  return isShapeStyle(style)
    ? evaluateShapeStyle(style, fields, catalogue).label
    : resolveText(catalogue, evaluatePointStyle(style, fields).label);
}

/** Which glyph to draw and with what: a shape (polygon or line) or a marker. */
export type GlyphSpec =
  | ({ readonly kind: "shape" } & ShapeGlyphProps)
  | ({ readonly kind: "marker" } & MarkerGlyphProps);

/** How big a feature's marker is drawn. */
export interface FeatureGlyphSize {
  /** Draws a point's marker at exactly this radius, instead of the map's. */
  readonly radius?: number;
  /** Otherwise draws it at the map's radius, but no larger than this. */
  readonly maxRadius?: number;
}

/**
 * How the map draws one feature, from its layer's style: its marker for a
 * point, its fill or stroke for a polygon or line. The Lit templates draw
 * what this says.
 */
export function featureGlyphSpec(
  definition: FeedLayerDefinition,
  fields: Readonly<Record<string, FieldValue>>,
  messages: MessageCatalogue,
  { radius, maxRadius = Number.POSITIVE_INFINITY }: FeatureGlyphSize = {},
): GlyphSpec {
  const { style } = definition;
  if (isShapeStyle(style)) {
    const look = evaluateShapeStyle(style, fields, messages);
    return {
      kind: "shape",
      swatch: style.geometry,
      colour: look.colour,
      pattern: look.pattern,
      dash: look.dash,
      width: look.width,
    };
  }
  const marker = evaluatePointStyle(style, fields);
  return {
    kind: "marker",
    shape: marker.shape,
    colour: marker.colour,
    radius: radius ?? Math.min(marker.radius, maxRadius),
  };
}

/**
 * How one line of a legend is drawn, or null for a words-only line (imagery
 * whose provider draws the colours), which has no glyph.
 */
export function legendGlyphSpec(entry: LegendEntry): GlyphSpec | null {
  if (entry.colour === undefined) {
    return null;
  }
  if (entry.swatch === "area" || entry.swatch === "line") {
    return {
      kind: "shape",
      swatch: entry.swatch,
      colour: entry.colour,
      pattern: entry.pattern,
      dash: entry.dash,
      width: entry.width,
    };
  }
  return {
    kind: "marker",
    shape: entry.shape,
    colour: entry.colour,
    radius: entry.radius,
  };
}
