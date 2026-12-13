// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** A labelled control: the visible label, then the control. */
export const field = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
});

/** The visible label above a control: the same look as a subheading, so Theme, Units and Privacy read as one level. */
export const fieldLabel = style({
  margin: 0,
  fontWeight: tokens.type.weight.semibold,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
});

/** The Language label: a language glyph, then the word, so the field is found without reading. */
export const languageLabel = style({
  display: "inline-flex",
  alignItems: "center",
  gap: tokens.space.xs,
});

/** The failed language load: the words, then Try again, wrapping as the room needs. */
export const languageStatus = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: tokens.space.xs,
  margin: 0,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/** The words of the failure, in the danger colour beside their icon. */
export const languageStatusError = style({
  display: "inline-flex",
  alignItems: "center",
  gap: tokens.space.xxs,
  color: tokens.colour.danger,
});
