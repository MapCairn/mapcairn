// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Styles for the brand exploration page. A surface carries its theme's
 * colours as custom properties, set from the token values, so the artwork
 * inside it takes them whichever theme the toolbar has chosen.
 */
import { tokens } from "@mapcairn/theme";
import { globalStyle, style } from "@vanilla-extract/css";

/** The custom property each artwork colour reads. */
export const VARS = {
  stone: "--brand-stone",
  halo: "--brand-halo",
  ink: "--brand-ink",
  tint: "--brand-tint",
  line: "--brand-line",
} as const;

/** A surface the artwork is shown on: a themed band with its own colours. */
export const surface = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "flex-end",
  gap: tokens.space.md,
  padding: tokens.space.md,
  borderRadius: tokens.radius.control,
  border: `1px solid ${tokens.colour.controlBoundary}`,
  backgroundColor: `var(${VARS.halo})`,
  color: `var(${VARS.ink})`,
  minInlineSize: 0,
});

/**
 * A busy backdrop: roads and water drawn with gradients in the theme's own
 * line and tint colours, so the artwork is judged over detail and not over a
 * flat fill.
 */
export const busy = style({
  backgroundImage: [
    `repeating-linear-gradient(32deg, transparent 0 1.4rem, var(${VARS.line}) 1.4rem 1.55rem)`,
    `repeating-linear-gradient(-58deg, transparent 0 2.4rem, var(${VARS.line}) 2.4rem 2.5rem)`,
    `radial-gradient(circle at 72% 28%, var(${VARS.tint}) 0 26%, transparent 27%)`,
    `radial-gradient(circle at 18% 82%, var(${VARS.tint}) 0 20%, transparent 21%)`,
  ].join(", "),
});

globalStyle(`${surface} .stone`, {
  fill: `var(${VARS.stone})`,
  stroke: `var(${VARS.stone})`,
});

globalStyle(`${surface} .halo`, {
  fill: `var(${VARS.halo})`,
  stroke: `var(${VARS.halo})`,
});

globalStyle(`${surface} .face`, { fill: `var(${VARS.halo})` });

globalStyle(`${surface} .mouth`, {
  fill: "none",
  stroke: `var(${VARS.halo})`,
});

globalStyle(`${surface} .trail`, {
  fill: "none",
  stroke: `var(${VARS.stone})`,
});

globalStyle(`${surface} .word`, { fill: `var(${VARS.ink})` });

globalStyle(`${surface} .word-accent`, { fill: `var(${VARS.stone})` });

globalStyle(`${surface} .pole`, {
  fill: "none",
  stroke: `var(${VARS.ink})`,
});

globalStyle(`${surface} .dial`, { fill: `var(${VARS.halo})` });

/** The grid of cells one concept fills: each cell is a surface and its caption. */
export const cells = style({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 22rem), 1fr))",
  gap: tokens.space.md,
  margin: 0,
  padding: 0,
  listStyle: "none",
});

/** One cell: a surface above its caption. */
export const cell = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
  margin: 0,
  minInlineSize: 0,
});

globalStyle(`${cell} figcaption`, {
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
});

/** A concept's name and what it is for, above its artwork. */
export const note = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
  maxInlineSize: "46rem",
});

globalStyle(`${note} p`, { margin: 0 });

/** The assessment at the end of a concept, in semibold so it stands out from the rationale. */
export const assessment = style({ fontWeight: tokens.type.weight.semibold });

/** A heading inside a concept, one step below its section heading. */
export const subheading = style({
  margin: 0,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  fontWeight: tokens.type.weight.semibold,
});
