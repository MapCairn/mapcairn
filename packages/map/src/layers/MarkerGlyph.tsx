// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type MarkerGlyphProps,
  type MarkerOutline,
  markerGlyphGeometry,
} from "./glyphGeometry";
import * as styles from "./Layers.css";

export type { MarkerGlyphProps } from "./glyphGeometry";

/** The SVG for one shape centred on the origin. */
function Outline({ outline }: { outline: MarkerOutline }) {
  switch (outline.kind) {
    case "circle":
      return <circle r={outline.r} />;
    case "rect":
      return (
        <rect
          x={outline.x}
          y={outline.y}
          width={outline.width}
          height={outline.height}
        />
      );
    case "polygon":
      return <polygon points={outline.points} />;
  }
}

/**
 * The marker a layer draws for a feature, as a small picture for the legend,
 * the list and the card, so words and map look the same: the fill over a
 * dark edge over a white halo, which shows on a light surface (the edge) and
 * a dark one (the halo) alike. Decorative: the words beside it carry the
 * meaning. Colours are SVG attributes, not styles, so they need nothing from
 * the Content-Security-Policy. The numbers come from `markerGlyphGeometry`,
 * which the Lit `markerGlyphTemplate` draws from too.
 */
export function MarkerGlyph(props: MarkerGlyphProps) {
  const geometry = markerGlyphGeometry(props);
  return (
    <svg
      className={styles.glyph}
      width={geometry.size}
      height={geometry.size}
      viewBox={geometry.viewBox}
      aria-hidden="true"
      focusable="false"
      strokeLinejoin="round"
    >
      <g
        fill={geometry.halo}
        stroke={geometry.halo}
        strokeWidth={geometry.haloStroke}
      >
        <Outline outline={geometry.outline} />
      </g>
      <g
        fill={geometry.edge}
        stroke={geometry.edge}
        strokeWidth={geometry.edgeStroke}
      >
        <Outline outline={geometry.outline} />
      </g>
      <g fill={geometry.fill}>
        <Outline outline={geometry.outline} />
      </g>
    </svg>
  );
}
