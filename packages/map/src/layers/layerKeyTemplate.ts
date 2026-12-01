// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LegendEntry } from "@mapcairn/core";
import { html, nothing, type TemplateResult } from "lit";
import { legendGlyphSpec } from "./glyphSpec";
import { glyphTemplate } from "./glyphTemplate";
import { legend, legendEntry, legendLabel } from "./Layers.css";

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
}

/**
 * A layer's key as a Lit template, the React `LayerKey`'s twin: one row for
 * each colour, shape or class its style draws, with the same glyph the map
 * uses and the words for it. It draws the side-by-side layout, which wraps as
 * the line fills; the stacked layout of the map key joins it when that moves.
 * Nothing is drawn for a layer whose definition has no key.
 */
export function layerKeyTemplate({
  entries,
  label,
  testId,
  patternPrefix,
}: LayerKeyTemplateOptions): TemplateResult | typeof nothing {
  if (entries.length === 0) {
    return nothing;
  }
  return html`<ul class=${legend} aria-label=${label} data-testid=${testId}>
    ${entries.map(
      (entry, index) =>
        html`<li class=${legendEntry}>${glyphTemplate(legendGlyphSpec(entry), `${patternPrefix}-${index}`)}<span class=${legendLabel}>${entry.label}</span></li>`,
    )}
  </ul>`;
}
