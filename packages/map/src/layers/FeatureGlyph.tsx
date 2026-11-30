// SPDX-License-Identifier: AGPL-3.0-only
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
import { useMessages } from "../services";
import { featureGlyphSpec, type GlyphSpec, legendGlyphSpec } from "./glyphSpec";
import { MarkerGlyph } from "./MarkerGlyph";
import { ShapeGlyph } from "./ShapeGlyph";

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

/** Props for {@link FeatureGlyph}. */
export interface FeatureGlyphProps {
  readonly definition: FeedLayerDefinition;
  readonly fields: Readonly<Record<string, FieldValue>>;
  /** Draws a point's marker at exactly this radius, instead of the map's. */
  readonly radius?: number;
  /** Otherwise draws it at the map's radius, but no larger than this. */
  readonly maxRadius?: number;
}

/**
 * The picture of how the map draws one feature, from its layer's style: its
 * marker for a point, its fill or stroke for a polygon or line.
 */
export function FeatureGlyph({
  definition,
  fields,
  radius,
  maxRadius,
}: FeatureGlyphProps) {
  const messages = useMessages();
  return (
    <GlyphFromSpec
      spec={featureGlyphSpec(definition, fields, messages, {
        radius,
        maxRadius,
      })}
    />
  );
}

/** The glyph for one line of a legend. */
export function LegendGlyph({ entry }: { readonly entry: LegendEntry }) {
  return <GlyphFromSpec spec={legendGlyphSpec(entry)} />;
}

/** Draws the glyph a {@link GlyphSpec} names. */
function GlyphFromSpec({ spec }: { readonly spec: GlyphSpec }) {
  if (spec.kind === "shape") {
    return (
      <ShapeGlyph
        swatch={spec.swatch}
        colour={spec.colour}
        pattern={spec.pattern}
        dash={spec.dash}
        width={spec.width}
      />
    );
  }
  return (
    <MarkerGlyph shape={spec.shape} colour={spec.colour} radius={spec.radius} />
  );
}
