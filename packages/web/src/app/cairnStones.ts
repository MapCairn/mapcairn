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

/** The width of the halo stroke that draws the line between stones. */
export const MARK_HALO_WIDTH = 30;

/** The width of each stone's own stroke, which rounds its corners. */
export const MARK_STONE_WIDTH = 16;

/** The view box that holds the stones and their halo, and no more. */
export const MARK_VIEW_BOX = "70 100 372 312";
