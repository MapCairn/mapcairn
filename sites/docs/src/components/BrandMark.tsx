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
      "85,371 101,337 157,321 253,314 333,316 401,327 427,357 407,387 287,397 125,393",
  },
  {
    points:
      "181,307 175,271 195,237 237,219 291,213 339,223 365,253 361,291 323,307 253,312",
  },
  {
    points:
      "141,205 151,185 203,171 293,165 357,171 383,189 369,209 289,219 193,219",
  },
  { points: "233,169 237,141 263,119 303,115 329,133 329,157 303,169 259,173" },
];

/** The view box that holds the stones and their halo, as the reference site's. */
export const MARK_VIEW_BOX = "70 100 372 312";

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
