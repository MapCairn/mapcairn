// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LegendEntry } from "@mapcairn/core";
import { html, nothing, type TemplateResult } from "lit";
import { legendGlyphSpec } from "./glyphSpec";
import { glyphTemplate } from "./glyphTemplate";
import * as styles from "./Layers.css";

/** How a layer's key arranges its rows. */
export type LayerKeyLayout = "wrap" | "stacked";

/** What {@link layerKeyTemplate} draws. */
export interface LayerKeyTemplateOptions {
  /** The rows, as `legendFor` gives them with the words already looked up. */
  readonly entries: readonly LegendEntry[];
  /** The list's accessible name, such as `Key for Earthquakes`. */
  readonly label: string;
  /** The list's `data-testid`. */
  readonly testId: string;
  /** How the rows sit. Defaults to `wrap`. */
  readonly layout?: LayerKeyLayout;
  /**
   * Starts each hatching pattern's `id`. An id is global to the page, so it
   * is unique for each list on it (two lists for one layer, the section's and
   * the map key's, take different prefixes).
   */
  readonly idPrefix: string;
}

/**
 * A layer's key as a Lit template: the React `LayerKey`'s twin, one row for
 * each entry with its glyph and words, in the same classes. Draws nothing for
 * a layer with no entries. The caller names the list, so two lists for one
 * layer can sit on a page under different names. The React copy is deleted
 * with its last React caller.
 */
export function layerKeyTemplate({
  entries,
  label,
  testId,
  layout = "wrap",
  idPrefix,
}: LayerKeyTemplateOptions): TemplateResult | typeof nothing {
  if (entries.length === 0) {
    return nothing;
  }
  const stacked = layout === "stacked";
  return html`<ul
    class=${stacked ? styles.legendStacked : styles.legend}
    aria-label=${label}
    data-testid=${testId}
  >${entries.map(
    (entry, index) =>
      html`<li
        class=${stacked ? styles.legendEntryStacked : styles.legendEntry}
      >${glyphTemplate(legendGlyphSpec(entry), `${idPrefix}-${index}`)}<span
          class=${styles.legendLabel}
        >${entry.label}</span></li>`,
  )}</ul>`;
}
