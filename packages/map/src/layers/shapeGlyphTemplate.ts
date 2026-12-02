// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, svg, type TemplateResult } from "lit";
import {
  type PatternMarks,
  type ShapeGlyphProps,
  shapeGlyphGeometry,
} from "./glyphGeometry";
import * as styles from "./Layers.css";

function marksTemplate(marks: PatternMarks): TemplateResult {
  if (marks.kind === "dot") {
    return svg`<circle cx=${marks.cx} cy=${marks.cy} r=${marks.r} fill=${marks.fill}></circle>`;
  }
  return svg`<path d=${marks.d} stroke=${marks.stroke} stroke-width=${marks.strokeWidth}></path>`;
}

/**
 * What a polygon or line looks like on the map, as a Lit template: the React
 * `ShapeGlyph`'s twin, drawn from the same `shapeGlyphGeometry` with the same
 * class, so the two look alike until the last React caller moves and the
 * React copy is deleted. Decorative, with colours and dashes as SVG
 * attributes, never styles.
 *
 * @param patternId - The `id` of the hatching pattern, used only for a
 *   hatched area. An id is global to the page, so the caller makes it unique
 *   for each glyph it draws.
 */
export function shapeGlyphTemplate(
  props: ShapeGlyphProps,
  patternId: string,
): TemplateResult {
  const geometry = shapeGlyphGeometry(props);
  const { box, line, hatch } = geometry;
  const body =
    props.swatch === "area"
      ? svg`<rect
          data-part="ground"
          x=${box.x}
          y=${box.y}
          width=${box.width}
          height=${box.height}
          fill=${geometry.ground}
        ></rect><rect
          data-part="fill"
          x=${box.x}
          y=${box.y}
          width=${box.width}
          height=${box.height}
          fill=${geometry.fill}
          fill-opacity=${geometry.fillOpacity}
        ></rect>${
          hatch
            ? svg`<rect
                data-part="hatch"
                x=${box.x}
                y=${box.y}
                width=${box.width}
                height=${box.height}
                fill=${`url(#${patternId})`}
              ></rect>`
            : nothing
        }<rect
          data-part="outline"
          x=${box.x}
          y=${box.y}
          width=${box.width}
          height=${box.height}
          fill="none"
          stroke=${geometry.edge}
          stroke-width=${geometry.stroke}
          stroke-dasharray=${geometry.dashArray ?? nothing}
        ></rect>`
      : svg`<line
          data-part="casing"
          x1=${line.x1}
          y1=${line.y}
          x2=${line.x2}
          y2=${line.y}
          stroke=${geometry.halo}
          stroke-width=${geometry.casingStroke}
          stroke-linecap="butt"
        ></line><line
          data-part="line"
          x1=${line.x1}
          y1=${line.y}
          x2=${line.x2}
          y2=${line.y}
          stroke=${geometry.fill}
          stroke-width=${geometry.stroke}
          stroke-dasharray=${geometry.dashArray ?? nothing}
          stroke-linecap="butt"
        ></line>`;
  return html`<svg
    class=${styles.glyph}
    width=${geometry.width}
    height=${geometry.height}
    viewBox=${geometry.viewBox}
    aria-hidden="true"
    focusable="false"
    data-pattern=${hatch?.pattern ?? nothing}
  >${
    hatch
      ? svg`<defs><pattern
          id=${patternId}
          width=${hatch.cell}
          height=${hatch.cell}
          patternUnits="userSpaceOnUse"
        >${marksTemplate(hatch.marks)}</pattern></defs>`
      : nothing
  }${body}</svg>`;
}
