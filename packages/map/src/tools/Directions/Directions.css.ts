// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { globalStyle, style } from "@vanilla-extract/css";

/**
 * A stop's disc on the map, in the route blue on its casing, so the stops
 * match the line the engine draws. A host's accent does not reach it.
 */
export const stopDisc = style({
  fill: tokens.colour.mapRoute,
  stroke: tokens.colour.mapRouteCasing,
  strokeWidth: tokens.focus.outerWidth,
});

/** The letter inside a stop's disc, in the casing colour, so the stops are told apart without colour. */
export const stopLetter = style({
  fill: tokens.colour.mapRouteCasing,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.small.size,
  fontWeight: tokens.type.weight.semibold,
  textAnchor: "middle",
  dominantBaseline: "central",
});

/** The panel: stacked groups with a gap between them. */
export const panel = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.md,
  boxSizing: "border-box",
  width: "100%",
  minWidth: 0,
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
});

/** A titled group inside the panel. */
export const group = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.sm,
  margin: 0,
  padding: 0,
});

/** A group's heading. */
export const groupHeading = style({
  margin: 0,
  fontSize: tokens.type.body.size,
  fontWeight: tokens.type.weight.semibold,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  selectors: { "&:focus-visible": focusRingStyle },
});

/** Quiet explanatory text. */
export const hint = style({
  margin: 0,
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/** The list of stops. */
export const stopList = style({
  display: "flex",
  flexDirection: "column",
  margin: 0,
  padding: 0,
  listStyle: "none",
});

/** One stop: its letter, its name and its buttons. */
export const stopRow = style({
  display: "flex",
  alignItems: "center",
  gap: tokens.space.sm,
  minHeight: tokens.size.minTarget,
  borderBottom: `1px solid ${tokens.colour.hairline}`,
  selectors: { "&:last-child": { borderBottom: "none" } },
});

/** The letter badge at the start of a stop row. */
export const badge = style({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
  width: tokens.space.lg,
  height: tokens.space.lg,
  borderRadius: tokens.radius.round,
  background: tokens.colour.accentFill,
  color: tokens.colour.accentContrast,
  fontWeight: tokens.type.weight.semibold,
  fontVariantNumeric: "tabular-nums",
});

/** A stop's name or coordinates. It wraps rather than overflow. */
export const stopName = style({
  flex: 1,
  minWidth: 0,
  overflowWrap: "anywhere",
  fontVariantNumeric: "tabular-nums",
});

/** A stop's reorder and remove buttons. */
export const stopActions = style({
  display: "flex",
  flexShrink: 0,
  gap: tokens.space.xxs,
});

/** A row of buttons that wraps on a narrow panel. */
export const actions = style({
  display: "flex",
  flexWrap: "wrap",
  gap: tokens.space.sm,
});

/**
 * The travel times: equal columns that fill the row, four across where they
 * fit and fewer, still equal, where they do not, so no button stands alone on
 * a second row at a different width.
 */
export const choices = style({
  display: "grid",
  gridTemplateColumns: `repeat(auto-fit, minmax(calc(${tokens.size.control} * 1.5), 1fr))`,
  gap: tokens.space.xs,
});

/** A choice's button: the label alone, so a small inset is enough. */
export const choice = style({ paddingInline: tokens.space.xs });

/**
 * The place search: one text field the width of the row, with its icon button
 * inside the field at the end, so the field keeps the whole row at any text
 * size and the search is one control to look at.
 */
export const searchRow = style({ display: "grid" });

/** The search button, in the field's cell at its end, level with it. */
export const searchSubmit = style({
  gridArea: "1 / 1",
  justifySelf: "end",
  alignSelf: "center",
  marginInlineEnd: tokens.space.xxs,
});

/** The text field of the place search, with room at its end for the button, so a placeholder or a query never runs under it. */
export const searchInput = style({
  gridArea: "1 / 1",
  minWidth: 0,
  minHeight: tokens.size.control,
  boxSizing: "border-box",
  paddingBlock: 0,
  paddingInlineStart: tokens.space.xs,
  paddingInlineEnd: `calc(${tokens.size.minTarget} + ${tokens.space.xxs})`,
  border: `1px solid ${tokens.colour.controlBoundary}`,
  borderRadius: tokens.radius.control,
  background: tokens.colour.surface,
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.large.size,
  lineHeight: tokens.type.large.lineHeight,
  selectors: { "&:focus-visible": focusRingStyle },
});

/** The results of a place search, as a list of buttons. */
export const resultList = style({
  display: "flex",
  flexDirection: "column",
  margin: 0,
  padding: 0,
  listStyle: "none",
});

/** The result card: the figures, then the details. */
export const result = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
  padding: tokens.space.md,
  borderRadius: tokens.radius.control,
  background: tokens.colour.accentTint,
});

/** The headline figures of a route or area. */
export const figures = style({
  margin: 0,
  fontSize: tokens.type.title.size,
  fontWeight: tokens.type.weight.semibold,
  lineHeight: tokens.type.title.lineHeight,
  letterSpacing: tokens.type.title.tracking,
  fontVariantNumeric: "tabular-nums",
});

/** The legs of a route with more than two stops. */
export const legList = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xxs,
  margin: 0,
  padding: 0,
  listStyle: "none",
  fontVariantNumeric: "tabular-nums",
});

/** An error or status line with a leading icon. */
export const statusLine = style({
  display: "flex",
  alignItems: "flex-start",
  gap: tokens.space.xs,
  margin: 0,
});

/* The words give way, so a button beside them keeps its own on one line. */
globalStyle(`${statusLine} > button`, { flexShrink: 0 });

/** The icon of an error line. */
export const errorIcon = style({
  flexShrink: 0,
  color: tokens.colour.danger,
});

/**
 * The result card's element. It adds no box of its own, so the card inside is
 * laid out as a child of the status block, as it was before.
 */
export const elementHost = style({ display: "contents" });
