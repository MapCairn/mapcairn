// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";

/**
 * The size of a control that stays put as the text grows, in CSS pixels: the
 * 48 px control size, which is twice the 24 px that WCAG 2.5.8 asks for. The
 * `size.control` token is 3rem, which is the same 48 px at the default text
 * size and 96 px at 200%. A pixel size is written here because the limit is one
 * of pixels; the 3rem side of the `min()` is 48 px only where the root font size
 * is the browser's 16 px, which is what "default text size" means in this file.
 */
export const FIXED_TARGET_SIZE = "48px";

/**
 * A control's side that is 3rem at the default text size and stops there as the
 * text grows, for a place where room is short at large text (the search pill
 * and the Draw toolbar on a small phone). A label inside it still grows with
 * the text and takes the height it needs.
 */
export const fixedTarget = `min(${tokens.size.control}, ${FIXED_TARGET_SIZE})`;

/**
 * The compact control size in CSS pixels, which `size.minTarget` (2.75rem) is
 * at the default text size.
 */
export const FIXED_COMPACT_TARGET_SIZE = "44px";

/** The compact counterpart of {@link fixedTarget}: 2.75rem at the default text size, and no more as the text grows. */
export const fixedCompactTarget = `min(${tokens.size.minTarget}, ${FIXED_COMPACT_TARGET_SIZE})`;
