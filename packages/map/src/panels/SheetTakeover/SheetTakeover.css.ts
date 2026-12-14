// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** The way back, then what replaced the panel's content. */
export const takeover = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.sm,
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
});

/**
 * The way back is as wide as its words, and its arrow starts in the content
 * column: the button keeps a small inset of its own for the focus ring and the
 * hover tint, and a negative margin of the same size hands the rest back (the
 * 1px border is left, so the arrow is a pixel in).
 */
export const back = style({
  alignSelf: "flex-start",
  paddingInlineStart: tokens.space.xs,
  marginInlineStart: `calc(-1 * ${tokens.space.xs})`,
});
