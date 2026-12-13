// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** The disclosure: its summary row, then the picker while it is open. */
export const row = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.md,
});

/**
 * The summary: one row at least the height of a target, with the words
 * ({@link words}) on the start side and a caret at the end. Its name is its
 * visible text, so what a person reads is what is announced.
 */
export const summary = style({
  display: "flex",
  alignItems: "center",
  gap: tokens.space.sm,
  boxSizing: "border-box",
  minHeight: tokens.size.minTarget,
  paddingInline: tokens.space.sm,
  border: `1px solid ${tokens.colour.controlBoundary}`,
  borderRadius: tokens.radius.inner,
  cursor: "pointer",
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  listStyle: "none",
  selectors: {
    "&::-webkit-details-marker": { display: "none" },
    "&:focus-visible": focusRingStyle,
  },
});

/**
 * The name of the section and the basemap now shown, as one run of text. They
 * share a line while they fit; where they do not (large text, a narrow
 * sheet), the basemap moves to the next line before it breaks a word, and a
 * word wider than the whole row is the only one that is broken.
 */
export const words = style({
  flex: "1 1 auto",
  minWidth: 0,
  overflowWrap: "break-word",
});

/** The section's name. */
export const label = style({
  fontWeight: tokens.type.weight.semibold,
});

/** The basemap now shown. */
export const value = style({
  color: tokens.colour.textMuted,
});

/** The caret, which turns over while the row is open. */
export const caret = style({
  flexShrink: 0,
  selectors: {
    "details[open] > summary > &": { transform: "rotate(180deg)" },
  },
});
