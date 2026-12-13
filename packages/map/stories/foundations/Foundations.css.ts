// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Styles for the foundations pages. They read the design tokens through the
 * theme contract, so a page follows the toolbar's theme, and add no value of
 * their own beyond layout.
 */
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { globalStyle, style } from "@vanilla-extract/css";

/** The border that outlines a sample, in the control-edge colour. */
const sampleEdge = `1px solid ${tokens.colour.controlBoundary}`;

/** A themed band: the page background and text colour of the theme it carries. */
export const band = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.md,
  padding: tokens.space.md,
  borderRadius: tokens.radius.control,
  border: sampleEdge,
  backgroundColor: tokens.colour.pageBackground,
  color: tokens.colour.text,
  minWidth: 0,
});

/** Wide tables scroll sideways inside their own focusable region. */
export const scroller = style({
  overflowX: "auto",
  maxWidth: "100%",
  selectors: { "&:focus-visible": { ...focusRingStyle } },
});

/** A data table of tokens. */
export const table = style({
  borderCollapse: "collapse",
  width: "100%",
  fontVariantNumeric: "tabular-nums",
});

globalStyle(`${table} caption`, {
  textAlign: "start",
  paddingBlockEnd: tokens.space.xs,
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
});

globalStyle(`${table} th, ${table} td`, {
  textAlign: "start",
  verticalAlign: "middle",
  padding: `${tokens.space.xs} ${tokens.space.sm}`,
  borderBlockEnd: `1px solid ${tokens.colour.hairline}`,
});

globalStyle(`${table} thead th`, {
  fontWeight: tokens.type.weight.semibold,
  whiteSpace: "nowrap",
});

/** A value in a table cell: no wrapping mid-token. */
export const value = style({ whiteSpace: "nowrap" });

/** A colour sample: a small block that shows a role. */
export const swatch = style({
  display: "inline-block",
  inlineSize: "3rem",
  blockSize: "1.5rem",
  verticalAlign: "middle",
  borderRadius: tokens.radius.inner,
  border: sampleEdge,
});

/** One foreground on one background. */
export const pairSample = style({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  inlineSize: "4rem",
  blockSize: "2rem",
  borderRadius: tokens.radius.inner,
  border: sampleEdge,
  fontWeight: tokens.type.weight.semibold,
});

/** A non-text pair: a bar in the foreground colour, with its edge. */
export const pairBar = style({
  display: "block",
  inlineSize: "2rem",
  blockSize: "0.25rem",
  borderRadius: tokens.radius.inner,
});

/** A floating surface sample: a card at one elevation. */
export const card = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minInlineSize: "8rem",
  minBlockSize: "5rem",
  padding: tokens.space.md,
  backgroundColor: tokens.colour.surfaceRaised,
  color: tokens.colour.text,
});

/** A grid of samples that wraps. */
export const grid = style({
  display: "flex",
  flexWrap: "wrap",
  gap: tokens.space.lg,
  margin: 0,
  padding: tokens.space.md,
  listStyle: "none",
});

/** One item of a grid: a sample and its label. */
export const gridItem = style({
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: tokens.space.xs,
  minInlineSize: "5.5rem",
  fontSize: tokens.type.small.size,
  textAlign: "center",
  overflowWrap: "anywhere",
});

/** The focus ring on a sample, as every interactive element draws it. */
export const focusSample = style({
  ...focusRingStyle,
  display: "inline-flex",
  alignItems: "center",
  padding: `${tokens.space.xs} ${tokens.space.md}`,
  borderRadius: tokens.radius.control,
  backgroundColor: tokens.colour.surfaceRaised,
  color: tokens.colour.text,
});

/** A bar as wide as a spacing step. */
export const spaceBar = style({
  display: "block",
  blockSize: tokens.space.xs,
  borderRadius: tokens.radius.inner,
  backgroundColor: tokens.colour.accent,
});

/** The colour an icon is drawn in: the text colour. */
export const iconColour = style({ color: tokens.colour.text });

/** One line of type sample. */
export const typeSample = style({ margin: 0, overflowWrap: "anywhere" });

/** A stack of overlapping cards, one for each z layer. */
export const stack = style({
  display: "grid",
  justifyItems: "start",
  alignContent: "start",
  isolation: "isolate",
  maxInlineSize: "28rem",
  listStyle: "none",
  margin: 0,
  padding: 0,
});

/** One card in the stack: every card takes the same grid cell and is offset by its margins, so the layers show. */
export const stackCard = style({
  gridArea: "1 / 1",
  alignSelf: "start",
  display: "flex",
  alignItems: "center",
  padding: `${tokens.space.xs} ${tokens.space.sm}`,
  inlineSize: "10rem",
  borderRadius: tokens.radius.control,
  border: sampleEdge,
  backgroundColor: tokens.colour.surfaceRaised,
  boxShadow: tokens.shadow.floating,
  fontSize: tokens.type.small.size,
});

/** The button that plays a motion sample: a control with the token edge, size and focus ring. */
export const play = style({
  minBlockSize: tokens.size.minTarget,
  padding: `0 ${tokens.space.md}`,
  marginInlineEnd: tokens.space.xs,
  font: "inherit",
  color: tokens.colour.text,
  backgroundColor: tokens.colour.surfaceRaised,
  border: sampleEdge,
  borderRadius: tokens.radius.control,
  cursor: "pointer",
  selectors: { "&:focus-visible": { ...focusRingStyle } },
});

/** The box a motion sample plays in. */
export const track = style({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  verticalAlign: "middle",
  inlineSize: tokens.size.minTarget,
  blockSize: tokens.size.minTarget,
  borderRadius: tokens.radius.control,
  border: sampleEdge,
});

/** The dot that grows and fades in when its button is pressed: transform and opacity only, as the motion tokens allow. */
export const dot = style({
  inlineSize: tokens.space.lg,
  blockSize: tokens.space.lg,
  borderRadius: tokens.radius.round,
  backgroundColor: tokens.colour.accent,
  opacity: 0.25,
  transform: "scale(0.5)",
  transitionProperty: "transform, opacity",
  transitionTimingFunction: tokens.motion.easing,
  selectors: {
    '[data-moved="true"] > &': { opacity: 1, transform: "scale(1)" },
  },
});

/** A transition duration for a dot, by token. */
export const dotDuration = {
  fast: style({ transitionDuration: tokens.motion.duration.fast }),
  base: style({ transitionDuration: tokens.motion.duration.base }),
  slow: style({ transitionDuration: tokens.motion.duration.slow }),
};

/** The dot that follows the spring easing. */
export const dotSpring = style({
  transitionTimingFunction: tokens.motion.spring,
  transitionDuration: tokens.motion.duration.slow,
});

/** The text of a result: weight, so it does not rest on colour alone. */
export const result = style({ fontWeight: tokens.type.weight.semibold });
