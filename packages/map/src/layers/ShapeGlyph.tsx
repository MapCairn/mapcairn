// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useId } from "react";
import {
  type PatternMarks,
  type ShapeGlyphProps,
  shapeGlyphGeometry,
} from "./glyphGeometry";
import * as styles from "./Layers.css";

export type { ShapeGlyphProps } from "./glyphGeometry";

/** The marks of one hatching pattern. */
function Marks({ marks }: { marks: PatternMarks }) {
  if (marks.kind === "dot") {
    return <circle cx={marks.cx} cy={marks.cy} r={marks.r} fill={marks.fill} />;
  }
  return (
    <path d={marks.d} stroke={marks.stroke} strokeWidth={marks.strokeWidth} />
  );
}

/**
 * What a polygon or line looks like on the map, as a small picture for the
 * legend, the list and the card, so the words and the map agree: the fill
 * over its hatching and ink outline, or the coloured line over a white
 * casing. Decorative: the words beside it carry the meaning. Colours are SVG
 * attributes, not styles, so they need nothing from the
 * Content-Security-Policy. The numbers come from `shapeGlyphGeometry`, which
 * the Lit `shapeGlyphTemplate` draws from too.
 */
export function ShapeGlyph(props: ShapeGlyphProps) {
  const patternId = `mapcairn-hatch-${useId().replaceAll(":", "")}`;
  const geometry = shapeGlyphGeometry(props);
  const { box, line, hatch } = geometry;
  return (
    <svg
      className={styles.glyph}
      width={geometry.width}
      height={geometry.height}
      viewBox={geometry.viewBox}
      aria-hidden="true"
      focusable="false"
      data-pattern={hatch?.pattern}
    >
      {hatch ? (
        <defs>
          <pattern
            id={patternId}
            width={hatch.cell}
            height={hatch.cell}
            patternUnits="userSpaceOnUse"
          >
            <Marks marks={hatch.marks} />
          </pattern>
        </defs>
      ) : null}
      {props.swatch === "area" ? (
        <>
          <rect
            data-part="fill"
            x={box.x}
            y={box.y}
            width={box.width}
            height={box.height}
            fill={geometry.fill}
            fillOpacity={geometry.fillOpacity}
          />
          {hatch ? (
            <rect
              data-part="hatch"
              x={box.x}
              y={box.y}
              width={box.width}
              height={box.height}
              fill={`url(#${patternId})`}
            />
          ) : null}
          <rect
            data-part="outline"
            x={box.x}
            y={box.y}
            width={box.width}
            height={box.height}
            fill="none"
            stroke={geometry.edge}
            strokeWidth={geometry.stroke}
            strokeDasharray={geometry.dashArray}
          />
        </>
      ) : (
        <>
          <line
            data-part="casing"
            x1={line.x1}
            y1={line.y}
            x2={line.x2}
            y2={line.y}
            stroke={geometry.halo}
            strokeWidth={geometry.casingStroke}
            strokeLinecap="butt"
          />
          <line
            data-part="line"
            x1={line.x1}
            y1={line.y}
            x2={line.x2}
            y2={line.y}
            stroke={geometry.fill}
            strokeWidth={geometry.stroke}
            strokeDasharray={geometry.dashArray}
            strokeLinecap="butt"
          />
        </>
      )}
    </svg>
  );
}
