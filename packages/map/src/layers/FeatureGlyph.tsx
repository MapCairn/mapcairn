// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LegendEntry } from "@mapcairn/core";
import { type GlyphSpec, legendGlyphSpec } from "./glyphSpec";
import { MarkerGlyph } from "./MarkerGlyph";
import { ShapeGlyph } from "./ShapeGlyph";

export { featureClass } from "./glyphSpec";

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
