// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { TemplateResult } from "lit";
import type { GlyphSpec } from "./glyphSpec";
import { markerGlyphTemplate } from "./markerGlyphTemplate";
import { shapeGlyphTemplate } from "./shapeGlyphTemplate";

/**
 * The glyph a {@link GlyphSpec} names, as a Lit template: a shape for a
 * polygon or line, a marker for a point. `patternId` is the hatching
 * pattern's page-wide unique `id`, and is used only by a hatched shape.
 */
export function glyphTemplate(
  spec: GlyphSpec,
  patternId: string,
): TemplateResult {
  if (spec.kind === "shape") {
    return shapeGlyphTemplate(spec, patternId);
  }
  return markerGlyphTemplate(spec);
}
