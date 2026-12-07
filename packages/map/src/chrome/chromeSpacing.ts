// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * The gap between slots and between groups, in CSS pixels: the 12 px
 * `space.sm` token. The chrome measures in pixels, so it keeps the number here
 * once, and a test keeps it equal to the token.
 */
export const CHROME_GAP_PX = 12;

/** The screen inset, in CSS pixels: the 12 px `space.inset` token. */
export const CHROME_INSET_PX = 12;

/**
 * 1rem at the default text size, in CSS pixels: the 16 px a browser starts
 * from, which the chrome compares the page's own `rem` with to tell large text.
 */
export const ROOT_FONT_SIZE_PX = 16;
