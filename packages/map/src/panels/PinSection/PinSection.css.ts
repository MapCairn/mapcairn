// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** The card body. The sheet or panel that holds it provides the surface and the title. */
export const card = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.sm,
  boxSizing: "border-box",
  width: "100%",
  minWidth: 0,
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
});

/** The coordinates, selectable so they can be copied by hand. */
export const coordinates = style({
  margin: 0,
  fontSize: tokens.type.large.size,
  lineHeight: tokens.type.large.lineHeight,
  letterSpacing: tokens.type.large.tracking,
  fontVariantNumeric: "tabular-nums",
  userSelect: "text",
  WebkitUserSelect: "text",
  overflowWrap: "anywhere",
});

/**
 * The address line, or the loading text, under the coordinates. The address
 * takes focus by script when the lookup button it replaces had it.
 */
export const address = style({
  margin: 0,
  color: tokens.colour.textMuted,
  overflowWrap: "anywhere",
  selectors: { "&:focus-visible": focusRingStyle },
});

/** The address lookup: its button, its state and the note on what is sent. */
export const lookup = style({
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: tokens.space.xs,
});

/** The note under the lookup button, saying what is sent and to whom. */
export const note = style({
  margin: 0,
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/** The two buttons. They wrap on a narrow card. */
export const actions = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: tokens.space.xs,
});

/** The inline result of a copy: an icon and text. */
export const feedback = style({
  display: "flex",
  alignItems: "center",
  gap: tokens.space.xs,
  margin: 0,
});

/** The icon in front of a successful copy. */
export const feedbackOk = style({ color: tokens.colour.accent });

/** The icon in front of a failed copy. */
export const feedbackError = style({ color: tokens.colour.danger });
