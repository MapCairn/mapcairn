// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ReactNode } from "react";

/**
 * One stone of the cairn, as the reference site draws it: the outline.
 * `brandMark.test.ts` keeps these equal to the reference site's, which are the
 * master in `docs/brand/logo-mark.svg`.
 */
export interface Stone {
  readonly points: string;
}

/** The cairn's four stones, bottom first. */
export const STONES: readonly Stone[] = [
  {
    points:
      "41,428 62,381 135,358 253,349 353,352 437,366 471,408 445,452 295,466 91,460",
  },
  {
    points:
      "172,343 161,281 185,231 238,205 298,196 353,210 382,255 377,310 332,337 256,346",
  },
  {
    points:
      "122,190 135,160 196,140 295,131 366,140 395,163 379,193 288,207 177,207",
  },
  {
    points: "219,137 224,90 253,54 298,46 330,72 332,113 301,134 251,143",
  },
];

/** The view box that holds the stones and their halo, as the reference site's. */
export const MARK_VIEW_BOX = "26 31 460 450";

/**
 * The MapCairn mark: four stones that take the accent through
 * `currentColor`, with a halo in the page's surface tone. Decorative.
 */
export function BrandMark(): ReactNode {
  return (
    <svg
      className="brand-mark"
      viewBox={MARK_VIEW_BOX}
      aria-hidden="true"
      focusable="false"
    >
      <g strokeLinejoin="round">
        {STONES.map(({ points }) => (
          <g key={points}>
            <polygon
              className="brand-mark-halo"
              strokeWidth="30"
              points={points}
            />
            <polygon
              className="brand-mark-stone"
              strokeWidth="16"
              points={points}
            />
          </g>
        ))}
      </g>
    </svg>
  );
}
