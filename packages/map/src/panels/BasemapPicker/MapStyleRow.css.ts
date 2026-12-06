// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRing, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** The disclosure: its summary row, then the picker while it is open. */
export const row = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.md,
});

/**
 * The summary: one row the height of a target, with the name of the section on
 * the start side, the current basemap and shape beside it and a caret at the
 * end. Its name is its visible text, so what a person reads is what is announced.
 */
export const summary = style({
  display: "flex",
  alignItems: "center",
  gap: tokens.space.sm,
  boxSizing: "border-box",
  minHeight: tokens.size.minTarget,
  paddingInline: tokens.space.sm,
  border: `1px solid ${tokens.color.controlBoundary}`,
  borderRadius: tokens.radius.inner,
  cursor: "pointer",
  color: tokens.color.text,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  listStyle: "none",
  selectors: {
    "&::-webkit-details-marker": { display: "none" },
    "&:focus-visible": focusRing,
  },
});

/** The section's name. */
export const label = style({
  fontWeight: tokens.type.weight.semibold,
});

/** The basemap and shape now shown. It gives way before the name, and wraps rather than clips. */
export const value = style({
  flex: "1 1 auto",
  minWidth: 0,
  color: tokens.color.textMuted,
  overflowWrap: "anywhere",
});

/** The caret, which turns over while the row is open. */
export const caret = style({
  flexShrink: 0,
  selectors: {
    "details[open] > summary > &": { transform: "rotate(180deg)" },
  },
});
