// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LegendEntry } from "@mapcairn/core";
import { html, nothing, type TemplateResult } from "lit";
import { legendGlyphSpec } from "./glyphSpec";
import { glyphTemplate } from "./glyphTemplate";
import {
  legend,
  legendEntry,
  legendEntryStacked,
  legendLabel,
  legendStacked,
} from "./Layers.css";

/** What {@link layerKeyTemplate} draws. */
export interface LayerKeyTemplateOptions {
  /** The rows: one for each colour, shape or class the layer's style draws. */
  readonly entries: readonly LegendEntry[];
  /** The list's accessible name, such as `Key for Earthquakes`. */
  readonly label: string;
  /** The list's `data-testid`. */
  readonly testId: string;
  /**
   * The start of each hatching pattern's `id`, which is global to the page: a
   * glyph's own is this, a hyphen and its position, so the caller makes the
   * start unique for each key it draws.
   */
  readonly patternPrefix: string;
  /**
   * How the rows sit: `wrap` (the default) side by side, wrapping as the line
   * fills; `stacked` one to a line, with the glyphs in a fixed-width column so
   * the words line up.
   */
  readonly layout?: LayerKeyLayout;
}

/** How a {@link layerKeyTemplate} arranges its rows. */
export type LayerKeyLayout = "wrap" | "stacked";

/**
 * A layer's key as a Lit template: one row for
 * each colour, shape or class its style draws, with the same glyph the map
 * uses and the words for it, side by side where they fit or one to a line
 * (`layout`). A row with no colour (imagery whose provider draws the colours)
 * has its words and no glyph. The list holds only its rows, so no text sits between them.
 * Nothing is drawn for a layer whose definition has no key.
 */
export function layerKeyTemplate({
  entries,
  label,
  testId,
  patternPrefix,
  layout = "wrap",
}: LayerKeyTemplateOptions): TemplateResult | typeof nothing {
  if (entries.length === 0) {
    return nothing;
  }
  const stacked = layout === "stacked";
  return html`<ul class=${stacked ? legendStacked : legend} aria-label=${label} data-testid=${testId}>${entries.map(
    (entry, index) =>
      html`<li class=${stacked ? legendEntryStacked : legendEntry}>${entryGlyph(entry, `${patternPrefix}-${index}`)}<span class=${legendLabel}>${entry.label}</span></li>`,
  )}</ul>`;
}

function entryGlyph(
  entry: LegendEntry,
  patternId: string,
): TemplateResult | typeof nothing {
  const spec = legendGlyphSpec(entry);
  return spec === null ? nothing : glyphTemplate(spec, patternId);
}
