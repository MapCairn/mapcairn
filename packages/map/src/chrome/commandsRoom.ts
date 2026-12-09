// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/** The name of the chrome's size container, which the pill and the bar read to place the Commands button. */
export const CHROME_CONTAINER = "chrome";

/**
 * What the pill spends on everything but its box while it holds Commands and
 * Search, in CSS pixels: the start padding (16), the end padding (4), two
 * compact buttons that stop growing with the text (2 by 44) and two gaps (2 by
 * 8). The sum is written out because a container query cannot read a token.
 */
const PILL_FIXED_PX = 124;

/**
 * The room the pill's box needs for its placeholder, in `em` of the chrome's
 * font size so that it follows the text size: "Search places" measures about
 * 6.66 em at 200 percent text, and the rest is headroom for the longer words
 * of another font or language.
 */
const PLACEHOLDER_EM = 7;

/**
 * The chrome width, in the chrome's own units, below which the pill has no
 * room to keep its whole placeholder beside Commands and Search. There the
 * pill leaves Commands out and the bar draws it. The `em` follows the text
 * size, so a phone that fits Commands in the pill at the default size draws
 * it in the bar at 200 percent.
 */
export const PILL_COMMANDS_MIN_WIDTH = `calc(${PLACEHOLDER_EM}em + ${PILL_FIXED_PX}px)`;
