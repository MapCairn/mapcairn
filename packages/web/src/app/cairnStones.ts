// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * One stone of the cairn: its outline polygon. The geometry is the master in
 * `docs/brand/logo-mark.svg`, bottom stone first.
 */
export interface Stone {
  readonly points: string;
}

/**
 * The cairn's stones, bottom first, in the master's coordinates: a calm
 * taper, with the thin third stone overhanging the one under it. The brand
 * mark, the product page's art and its link preview image all draw them.
 */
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

/** The width of the halo stroke that draws the line between stones. */
export const MARK_HALO_WIDTH = 30;

/** The width of each stone's own stroke, which rounds its corners. */
export const MARK_STONE_WIDTH = 16;

/** The view box that holds the stones and their halo, and no more. */
export const MARK_VIEW_BOX = "26 31 460 450";
