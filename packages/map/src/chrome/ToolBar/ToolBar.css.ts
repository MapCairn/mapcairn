// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRing, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

const notDisabled = ':not([aria-disabled="true"])';

/**
 * The bar: its labelled buttons on one floating surface (the surface classes
 * come from the template). The buttons share the row and grow to fill it, each
 * as wide as its label, and a button that no longer fits goes to the next row,
 * so a long label, a narrow screen or large text never cuts a label or draws
 * one over another.
 */
export const bar = style({
  display: "flex",
  flexWrap: "wrap",
  gap: tokens.space.xxs,
  padding: tokens.space.xxs,
  width: "100%",
  boxSizing: "border-box",
});

/**
 * One button of the bar: the icon above its label, at least the 48 px control
 * size, with the label wrapping inside the button when it must. The open tool
 * is tinted and carries a mark (`openMark`) so that it reads without colour.
 */
export const barButton = style({
  display: "flex",
  flex: "1 1 auto",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: tokens.space.xxs,
  boxSizing: "border-box",
  minWidth: tokens.size.control,
  minHeight: tokens.size.control,
  margin: 0,
  paddingBlock: tokens.space.xs,
  paddingInline: tokens.space.xs,
  border: "none",
  borderRadius: tokens.radius.inner,
  backgroundColor: "transparent",
  color: tokens.color.text,
  fontFamily: tokens.type.family,
  fontWeight: tokens.type.weight.semibold,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
  cursor: "pointer",
  transition: `transform ${tokens.motion.duration.fast} ${tokens.motion.easing}`,
  selectors: {
    "&:focus-visible": focusRing,
    [`&:active${notDisabled}`]: { transform: "scale(0.98)" },
    '&[aria-expanded="true"], &[aria-pressed="true"]': {
      backgroundColor: tokens.color.accentTint,
      color: tokens.color.accent,
    },
  },
  "@media": {
    "(hover: hover)": {
      selectors: {
        "&:hover": { backgroundColor: tokens.color.hairline },
        '&:hover[aria-expanded="true"], &:hover[aria-pressed="true"]': {
          backgroundColor: tokens.color.accentTint,
        },
      },
    },
  },
});

/** The words of a button. They wrap on a space and, only if one word is longer than the button, inside it. */
export const barLabel = style({
  maxWidth: "100%",
  textAlign: "center",
  overflowWrap: "break-word",
});

/**
 * The place under a button's label for the mark of an open tool. It is in the
 * flow, with the same box open or shut, so a button keeps its height as it opens.
 */
const markBox = {
  alignSelf: "center",
  flexShrink: 0,
  width: tokens.space.md,
  height: tokens.space.xxs,
  borderRadius: tokens.radius.inner,
} as const;

/** The mark of a shut tool: the place, with nothing drawn in it. */
export const shutMark = style({ ...markBox, backgroundColor: "transparent" });

/**
 * The mark of an open tool, which keeps its own colour under forced colours,
 * where the accent maps to a system colour that a forced background would
 * erase.
 */
export const openMark = style({
  ...markBox,
  backgroundColor: tokens.color.accent,
  forcedColorAdjust: "none",
});

// Last in the file: a style added earlier renumbers the class names after it,
// which the server skeleton shares.
/** The element's own box: none, so its section is laid out as the slot's child. */
export const elementHost = style({ display: "contents" });
