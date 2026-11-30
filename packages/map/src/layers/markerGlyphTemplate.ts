// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, svg, type TemplateResult } from "lit";
import {
  type MarkerGlyphProps,
  type MarkerOutline,
  markerGlyphGeometry,
} from "./glyphGeometry";
import * as styles from "./Layers.css";

function outlineTemplate(outline: MarkerOutline): TemplateResult {
  switch (outline.kind) {
    case "circle":
      return svg`<circle r=${outline.r}></circle>`;
    case "rect":
      return svg`<rect
        x=${outline.x}
        y=${outline.y}
        width=${outline.width}
        height=${outline.height}
      ></rect>`;
    case "polygon":
      return svg`<polygon points=${outline.points}></polygon>`;
  }
}

/**
 * The marker a layer draws for a feature, as a Lit template: the React
 * `MarkerGlyph`'s twin, drawn from the same `markerGlyphGeometry` with the
 * same class. The React copy is deleted with its last React caller.
 * Decorative, with colours as SVG attributes, never styles.
 */
export function markerGlyphTemplate(props: MarkerGlyphProps): TemplateResult {
  const geometry = markerGlyphGeometry(props);
  const outline = outlineTemplate(geometry.outline);
  return html`<svg
    class=${styles.glyph}
    width=${geometry.size}
    height=${geometry.size}
    viewBox=${geometry.viewBox}
    aria-hidden="true"
    focusable="false"
    stroke-linejoin="round"
  ><g
      fill=${geometry.halo}
      stroke=${geometry.halo}
      stroke-width=${geometry.haloStroke}
    >${outline}</g><g
      fill=${geometry.edge}
      stroke=${geometry.edge}
      stroke-width=${geometry.edgeStroke}
    >${outline}</g><g fill=${geometry.fill}>${outline}</g></svg>`;
}
