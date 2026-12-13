// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Styles for the identity page that the tools do not own: the tiles, the
 * route the engine draws (here as SVG, in the route roles), and the chrome
 * samples' frame. Every mark a tool draws as SVG uses that tool's own class.
 */
import { tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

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
  border: `1px solid ${tokens.colour.hairline}`,
});

/** The casing under a route. */
export const routeCasing = style({
  fill: "none",
  stroke: tokens.colour.mapRouteCasing,
  strokeWidth: `calc(${tokens.space.xs} + ${tokens.space.xxs})`,
  ...roundStroke,
});

/** A route's line. */
export const routeLine = style({
  fill: "none",
  stroke: tokens.colour.mapRoute,
  strokeWidth: `calc(${tokens.space.xxs} + ${tokens.focus.innerWidth})`,
  ...roundStroke,
});

/** A row of chrome samples that wraps. */
export const chromeRow = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: tokens.space.md,
});

/** The label and secondary text of a row sample, stacked. */
export const rowText = style({
  display: "flex",
  flexDirection: "column",
  flex: "1 1 auto",
});

/** The check of the selected row sample, in the accent. */
export const rowCheck = style({
  flexShrink: 0,
  inlineSize: tokens.space.md,
  blockSize: tokens.space.md,
  fill: "none",
  stroke: tokens.colour.accent,
  strokeWidth: tokens.focus.innerWidth,
  strokeLinecap: "round",
  strokeLinejoin: "round",
});

/** The secondary line of a row sample. */
export const rowMuted = style({
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
});

/** Link text: the accent, which stays the text role. */
export const link = style({
  color: tokens.colour.accent,
  textDecoration: "underline",
});

/** The surface the chrome samples sit on. */
export const chromeSurface = style({
  padding: tokens.space.md,
  borderRadius: tokens.radius.control,
  backgroundColor: tokens.colour.surface,
});

/** A chip: the accent tint, which stays the role for a chip, a pressed bar button and a hover. */
export const chip = style({
  display: "inline-flex",
  alignItems: "center",
  minBlockSize: tokens.size.minTarget,
  padding: `0 ${tokens.space.sm}`,
  borderRadius: tokens.radius.pill,
  border: `1px solid ${tokens.colour.accent}`,
  backgroundColor: tokens.colour.accentTint,
  color: tokens.colour.text,
});
