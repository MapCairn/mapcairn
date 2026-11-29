// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * The fixture page's own styles. Importing `tokens` and using it also brings
 * the token stylesheet into the page, because `@mapcairn/theme` is side-effect
 * free and only a used import keeps its CSS.
 */
import { focusRing, tokens } from "@mapcairn/theme";
import { globalStyle, style } from "@vanilla-extract/css";

globalStyle("*, *::before, *::after", { boxSizing: "border-box" });

globalStyle("html", {
  colorScheme: "light",
  backgroundColor: tokens.color.pageBackground,
  "@media": { "(prefers-color-scheme: dark)": { colorScheme: "dark" } },
});

globalStyle("body", {
  margin: 0,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  color: tokens.color.text,
  backgroundColor: tokens.color.pageBackground,
});

// The default ring for anything a component has not styled, as the host's
// global stylesheet sets it.
globalStyle(":where(:focus-visible)", {
  outline: focusRing.outline,
  outlineOffset: focusRing.outlineOffset,
});

/** The centred column the page sits in. */
export const main = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.lg,
  width: "100%",
  maxWidth: "72rem",
  marginInline: "auto",
  padding: tokens.space.inset,
});

/** The components, one demo under another. */
export const section = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.md,
  minWidth: 0,
});

/** The page's h1 and h2, at the title size. */
export const title = style({
  margin: 0,
  fontSize: tokens.type.title.size,
  lineHeight: tokens.type.title.lineHeight,
  letterSpacing: tokens.type.title.tracking,
  fontWeight: tokens.type.weight.semibold,
});

/** A component's h3. */
export const subTitle = style({
  margin: 0,
  fontSize: tokens.type.large.size,
  lineHeight: tokens.type.large.lineHeight,
  letterSpacing: tokens.type.large.tracking,
  fontWeight: tokens.type.weight.semibold,
});

/** Explanatory text, kept to a readable line length. */
export const prose = style({
  margin: 0,
  maxWidth: "42rem",
  color: tokens.color.textMuted,
});

/** Small muted text for the label of a state. */
export const caption = style({
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
  color: tokens.color.textMuted,
  fontVariantNumeric: "tabular-nums",
  overflowWrap: "anywhere",
});

/** Tabular figures, so numbers line up. */
export const figures = style({ fontVariantNumeric: "tabular-nums" });

/** One component's demo, under its h3. */
export const demo = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.sm,
  minWidth: 0,
  padding: tokens.space.md,
  borderRadius: tokens.radius.sheet,
  backgroundColor: tokens.color.surfaceRaised,
  border: `1px solid ${tokens.color.hairline}`,
});

/** The states of one component, labelled, wrapping on narrow screens. */
export const states = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "flex-start",
  gap: tokens.space.md,
  margin: 0,
  padding: 0,
  listStyle: "none",
});

/** One labelled state of a component, as wide as its content. */
export const state = style({
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: tokens.space.xxs,
  minWidth: 0,
  maxWidth: "100%",
});

/** A state that needs the full width of the demo, such as a slider or a message. */
export const wideState = style([state, { flex: "1 1 18rem" }]);

/** Makes a demo fill the width of its state. */
export const fullWidth = style({ width: "100%" });

/** A plain list with no bullets or indent. */
export const list = style({
  margin: 0,
  padding: 0,
  listStyle: "none",
  width: "100%",
});

/** Text inside a Surface demo, padded so the surface shows around it. */
export const surfaceSample = style({
  margin: 0,
  minWidth: "8rem",
  padding: tokens.space.md,
});
