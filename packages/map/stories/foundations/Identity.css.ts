// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Styles for the identity proposal page: the proposed map roles drawn the way
 * the overlays draw them (a line on a wider halo, round vertices for a drawn
 * shape, square ones for a measurement), and the split accent roles on chrome
 * samples. Every colour is a token; the measure ink, which is not a role yet,
 * is set on each mark from `measureInk` (`identityProposal.ts`) by the page.
 */
import { mapOverlayTokens, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** Width of a line, as the overlays draw it. */
const lineWidth = tokens.space.xxs;
/** Width of the halo under a line. */
const haloWidth = `calc(${tokens.space.xxs} + 2 * ${tokens.focus.innerWidth})`;
/** Width of an outline or a vertex edge. */
const outlineWidth = tokens.focus.outerWidth;
/** The dash of a selected feature's outline and of a measure line. */
const dash = `${tokens.space.xs} ${tokens.space.xs}`;

const roundStroke = {
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** A grid of map tiles that wraps. */
export const tiles = style({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(15rem, 1fr))",
  gap: tokens.space.md,
  margin: 0,
  padding: 0,
  listStyle: "none",
});

/** One tile: a simulated basemap area and its name. */
export const tile = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xxs,
  margin: 0,
  fontSize: tokens.type.small.size,
});

/** The drawing on a tile. Its background is the basemap area's colour. */
export const tileArt = style({
  display: "block",
  inlineSize: "100%",
  blockSize: "auto",
  borderRadius: tokens.radius.inner,
  border: `1px solid ${tokens.color.hairline}`,
});

/** The halo under any line. */
export const halo = style({
  fill: "none",
  stroke: mapOverlayTokens.halo,
  strokeWidth: haloWidth,
  ...roundStroke,
});

/** A drawn shape's fill. */
export const drawFill = style({
  fill: tokens.color.mapDrawFill,
  stroke: "none",
});

/** A drawn shape's line. */
export const drawLine = style({
  fill: "none",
  stroke: tokens.color.mapDrawLine,
  strokeWidth: lineWidth,
  ...roundStroke,
});

/** A drawn shape's vertex: a round handle. */
export const drawVertex = style({
  fill: mapOverlayTokens.halo,
  stroke: tokens.color.mapDrawLine,
  strokeWidth: outlineWidth,
});

/** The selected vertex: filled and larger, so it differs by more than colour. */
export const drawVertexSelected = style({
  fill: tokens.color.mapDrawLine,
  stroke: mapOverlayTokens.halo,
  strokeWidth: `calc(${outlineWidth} * 2)`,
});

/** A measure line: dashed like a surveyor's tape. The ink is set by the page. */
export const measureLine = style({
  fill: "none",
  strokeWidth: lineWidth,
  strokeDasharray: dash,
  strokeLinecap: "butt",
});

/** A measure vertex: a square, so it is not mistaken for a drawn shape's. */
export const measureVertex = style({
  fill: mapOverlayTokens.halo,
  strokeWidth: outlineWidth,
});

/** The distance label's background: a pill in the measure ink. */
export const measureLabel = style({
  stroke: mapOverlayTokens.halo,
  strokeWidth: tokens.focus.innerWidth,
});

/** The distance label's text, in the halo colour on the ink. */
export const measureLabelText = style({
  fill: mapOverlayTokens.halo,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.small.size,
  fontWeight: tokens.type.weight.semibold,
  fontVariantNumeric: "tabular-nums",
  textAnchor: "middle",
  dominantBaseline: "central",
});

/** A selected area's tint. */
export const selectionFill = style({
  fill: tokens.color.mapSelectionFill,
  stroke: "none",
});

/** A selected feature's dashed outline. */
export const selectionLine = style({
  fill: "none",
  stroke: tokens.color.mapSelection,
  strokeWidth: lineWidth,
  strokeDasharray: dash,
  ...roundStroke,
});

/** The halo under a hovered feature's thin outline, so it reads on any basemap. */
export const hoverHalo = style({
  fill: "none",
  stroke: mapOverlayTokens.halo,
  strokeWidth: `calc(${outlineWidth} + 2 * ${tokens.focus.innerWidth})`,
  ...roundStroke,
});

/** A hovered feature's outline: thin and solid, with no dashes and no badge, so hover differs from selection by shape. */
export const hoverLine = style({
  fill: "none",
  stroke: tokens.color.mapSelection,
  strokeWidth: outlineWidth,
  ...roundStroke,
});

/** The disc of a selection's check badge. */
export const selectionBadge = style({
  fill: tokens.color.mapSelection,
  stroke: mapOverlayTokens.halo,
  strokeWidth: tokens.focus.innerWidth,
});

/** The tick inside the check badge. */
export const selectionCheck = style({
  fill: "none",
  stroke: mapOverlayTokens.halo,
  strokeWidth: tokens.focus.innerWidth,
  ...roundStroke,
});

/** The casing under a route. */
export const routeCasing = style({
  fill: "none",
  stroke: tokens.color.mapRouteCasing,
  strokeWidth: `calc(${tokens.space.xs} + ${tokens.space.xxs})`,
  ...roundStroke,
});

/** A route's line. */
export const routeLine = style({
  fill: "none",
  stroke: tokens.color.mapRoute,
  strokeWidth: `calc(${tokens.space.xxs} + ${tokens.focus.innerWidth})`,
  ...roundStroke,
});

/** A route stop's disc: a map mark in the route's colour, on its casing. */
export const stopDisc = style({
  fill: tokens.color.mapRoute,
  stroke: tokens.color.mapRouteCasing,
  strokeWidth: outlineWidth,
});

/**
 * A route stop's letter, so stops never depend on colour. The stop is a map
 * mark, so the letter is in the casing colour on the route, which a host's
 * accent never changes (4.5:1 in `mapRoles.test.ts`).
 */
export const stopLetter = style({
  fill: tokens.color.mapRouteCasing,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.small.size,
  fontWeight: tokens.type.weight.semibold,
  textAnchor: "middle",
  dominantBaseline: "central",
});

/** A row of chrome samples that wraps. */
export const chromeRow = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: tokens.space.md,
});

const control = {
  display: "inline-flex",
  alignItems: "center",
  minBlockSize: tokens.size.minTarget,
  padding: `0 ${tokens.space.md}`,
  borderRadius: tokens.radius.control,
  fontWeight: tokens.type.weight.semibold,
} as const;

/** A filled control in the current accent. */
export const fillNow = style({
  ...control,
  backgroundColor: tokens.color.accent,
  color: tokens.color.accentContrast,
});

/** A filled control in the proposed fill role. */
export const fillProposed = style({
  ...control,
  backgroundColor: tokens.color.accentFill,
  color: tokens.color.accentContrast,
});

const row = {
  display: "flex",
  flexDirection: "column",
  minInlineSize: "12rem",
  padding: `${tokens.space.xs} ${tokens.space.md}`,
  borderRadius: tokens.radius.inner,
  backgroundColor: tokens.color.surface,
  color: tokens.color.text,
} as const;

/** A selected row on the current chip tint. */
export const rowNow = style({
  ...row,
  backgroundColor: tokens.color.accentTint,
});

/**
 * A selected row on the proposed role, with an accent edge at its start and a
 * check, so selection does not rest on the tint alone. Under forced colours the
 * tint becomes `Canvas` and the edge `Highlight`, which carries the selection.
 */
export const rowProposed = style({
  ...row,
  flexDirection: "row",
  alignItems: "center",
  gap: tokens.space.sm,
  backgroundColor: tokens.color.selectedRow,
  borderInlineStart: `${tokens.space.xxs} solid ${tokens.color.accent}`,
});

/** The label and secondary text of a row sample, stacked. */
export const rowText = style({
  display: "flex",
  flexDirection: "column",
  flex: "1 1 auto",
});

/** The check of the proposed selected row, in the accent. */
export const rowCheck = style({
  flexShrink: 0,
  inlineSize: tokens.space.md,
  blockSize: tokens.space.md,
  fill: "none",
  stroke: tokens.color.accent,
  strokeWidth: tokens.focus.innerWidth,
  strokeLinecap: "round",
  strokeLinejoin: "round",
});

/** The secondary line of a row sample. */
export const rowMuted = style({
  color: tokens.color.textMuted,
  fontSize: tokens.type.small.size,
});

/** Link text: the accent, which stays the text role. */
export const link = style({
  color: tokens.color.accent,
  textDecoration: "underline",
});

/** The surface the chrome samples sit on. */
export const chromeSurface = style({
  padding: tokens.space.md,
  borderRadius: tokens.radius.control,
  backgroundColor: tokens.color.surface,
});
