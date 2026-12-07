// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRing, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** A native input or select, as tall as every other control. */
export const nativeInput = style({
  boxSizing: "border-box",
  minHeight: tokens.size.minTarget,
  paddingInline: tokens.space.sm,
  border: `1px solid ${tokens.color.controlBoundary}`,
  borderRadius: tokens.radius.inner,
  backgroundColor: tokens.color.surfaceRaised,
  color: tokens.color.text,
  fontFamily: tokens.type.family,
  fontWeight: tokens.type.weight.regular,
  fontSize: tokens.type.large.size,
  lineHeight: tokens.type.large.lineHeight,
  fontVariantNumeric: "tabular-nums",
  selectors: {
    "&:focus-visible": focusRing,
    "&:disabled": { opacity: 0.5 },
  },
});
