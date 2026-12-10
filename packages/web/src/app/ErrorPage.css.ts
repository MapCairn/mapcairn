// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import { globalStyle, style } from "@vanilla-extract/css";

/** Fills the fixed page and centres the message. */
export const page = style({
  display: "grid",
  placeItems: "center",
  height: "100%",
  padding: tokens.space.inset,
  overflowY: "auto",
  backgroundColor: tokens.color.pageBackground,
});

/** The cairn and the card, one above the other, centred together. */
export const stack = style({
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: tokens.space.lg,
});

/** How many control heights tall the not-found page's cairn stands. */
const CAIRN_HEIGHT_IN_CONTROLS = 3;

/**
 * The not-found page's cairn: a brand moment, so it is large, in the accent,
 * as tall as three controls. The page does not load the header's brand
 * stylesheet, so the stones and their halo are painted here: each stone is a
 * halo polygon in the page's ground, then the stone in the accent.
 */
export const cairn = style({
  display: "block",
  height: `calc(${tokens.size.control} * ${CAIRN_HEIGHT_IN_CONTROLS})`,
  width: "auto",
  color: tokens.color.accent,
});

globalStyle(`${cairn} polygon:nth-of-type(odd)`, {
  fill: tokens.color.pageBackground,
  stroke: tokens.color.pageBackground,
});

globalStyle(`${cairn} polygon:nth-of-type(even)`, {
  fill: "currentColor",
  stroke: "currentColor",
});

/** The message card: opaque, so it reads the same over any background. */
export const card = style({
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: tokens.space.md,
  maxWidth: "32rem",
  padding: tokens.space.lg,
  borderRadius: tokens.radius.sheet,
  backgroundColor: tokens.color.surfaceRaised,
  boxShadow: tokens.shadow.sheet,
  color: tokens.color.text,
});

/** The page's `h1`, in the title size, as the one heading on the error page. */
export const title = style({
  margin: 0,
  fontSize: tokens.type.title.size,
  lineHeight: tokens.type.title.lineHeight,
  letterSpacing: tokens.type.title.tracking,
  fontWeight: tokens.type.weight.semibold,
});

/** The explanation under the title, in muted text so the title leads. */
export const message = style({
  margin: 0,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  color: tokens.color.textMuted,
});

/** A standalone link: a full-size target (WCAG 2.5.8), its text centred in it. */
export const link = style({
  display: "inline-flex",
  alignItems: "center",
  minHeight: tokens.size.minTarget,
  color: tokens.color.accent,
  textUnderlineOffset: "0.2em",
});
