// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/**
 * A filled accent text button with a leading icon slot, at least the control
 * size tall. It keeps a 1px transparent border so forced colours paints its
 * shape.
 */
export const button = style({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: tokens.space.xs,
  boxSizing: "border-box",
  minHeight: tokens.size.control,
  margin: 0,
  paddingBlock: tokens.space.xs,
  paddingInline: tokens.space.md,
  border: "1px solid transparent",
  borderRadius: tokens.radius.control,
  backgroundColor: tokens.colour.accentFill,
  color: tokens.colour.accentContrast,
  fontFamily: tokens.type.family,
  fontWeight: tokens.type.weight.semibold,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  cursor: "pointer",
  transition: `transform ${tokens.motion.duration.fast} ${tokens.motion.easing}, opacity ${tokens.motion.duration.fast} ${tokens.motion.easing}`,
  selectors: {
    "&:focus-visible": focusRingStyle,
    "&:active": { transform: "scale(0.98)" },
  },
  "@media": {
    "(hover: hover)": {
      selectors: { "&:hover": { opacity: 0.9 } },
    },
  },
});
