// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Styles for the landing page. Calm by design: one mark, one accent, and the
 * design tokens for everything else, so the page follows the toolbar's theme.
 */
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { globalStyle, style } from "@vanilla-extract/css";

/** The mark beside the name, sized from the name's own type size. */
export const hero = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  columnGap: tokens.space.lg,
  rowGap: tokens.space.md,
  fontSize: tokens.type.display.size,
  lineHeight: tokens.type.display.lineHeight,
  paddingBlock: tokens.space.lg,
});

/** The cairn, drawn in the accent over the page colour. */
export const mark = style({
  flexShrink: 0,
  inlineSize: "2em",
  blockSize: "2em",
});

/** A stone of the master file, in the accent. */
globalStyle(`${mark} .stone`, {
  fill: tokens.colour.accent,
  stroke: tokens.colour.accent,
});

/** The halo that draws the line between stones: the page colour, so it must sit on the page. */
globalStyle(`${mark} .halo`, {
  fill: tokens.colour.pageBackground,
  stroke: tokens.colour.pageBackground,
});

/** The name and the tagline, one under the other. */
export const headline = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
  minWidth: 0,
});

/** The h1, at the display size. */
export const name = style({
  margin: 0,
  fontSize: tokens.type.display.size,
  lineHeight: tokens.type.display.lineHeight,
  letterSpacing: tokens.type.display.tracking,
  fontWeight: tokens.type.weight.semibold,
  overflowWrap: "anywhere",
});

/** The tagline, in the accent. */
export const tagline = style({
  margin: 0,
  fontSize: tokens.type.title.size,
  lineHeight: tokens.type.title.lineHeight,
  fontWeight: tokens.type.weight.semibold,
  color: tokens.colour.accent,
});

/** The one sentence on what the workbench is. */
export const summary = style({
  margin: 0,
  maxWidth: "36rem",
  fontSize: tokens.type.large.size,
  lineHeight: tokens.type.large.lineHeight,
});

/** The parts of the workbench, as cards that wrap to the width. */
export const cards = style({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 18rem), 1fr))",
  gap: tokens.space.md,
  margin: 0,
  padding: 0,
  listStyle: "none",
});

/** One part of the workbench. */
export const card = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xxs,
  minWidth: 0,
  padding: tokens.space.md,
  borderRadius: tokens.radius.sheet,
  backgroundColor: tokens.colour.surfaceRaised,
  border: `1px solid ${tokens.colour.hairline}`,
});

/** A card's note, under its link. */
export const note = style({
  margin: 0,
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
});

/** A plain list of links or toolbar controls. */
export const list = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
  margin: 0,
  paddingInlineStart: tokens.space.lg,
  maxWidth: "42rem",
});

/** A link in the page: the accent, underlined, with the focus ring. */
export const link = style({
  color: tokens.colour.accent,
  fontWeight: tokens.type.weight.semibold,
  textDecorationThickness: "from-font",
  textUnderlineOffset: "0.2em",
  overflowWrap: "anywhere",
  selectors: { "&:focus-visible": { ...focusRingStyle } },
});
