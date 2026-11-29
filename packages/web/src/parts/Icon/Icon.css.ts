// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/**
 * The icon box. Size comes from the token and wins over the `width` and
 * `height` attributes the icon writes, so an icon can never be sized off the
 * system.
 */
export const icon = style({
  display: "block",
  flexShrink: 0,
  width: tokens.size.icon,
  height: tokens.size.icon,
});

/**
 * Flips a glyph that points along the reading direction (next, back, a
 * disclosure arrow) when the page reads right to left. A glyph that does not
 * (a clock, a magnifier, a logo) is not given this.
 */
export const mirroredInRtl = style({
  selectors: { '[dir="rtl"] &': { transform: "scaleX(-1)" } },
});
