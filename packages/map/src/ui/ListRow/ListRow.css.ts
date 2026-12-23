// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";
import { primitiveRecipe } from "../primitiveRecipe";

/**
 * The box every list-style row shares: its gap, the 48 px floor, the padding
 * and the clear start edge a selection fills. The search results spread it too,
 * so a result row and a choice row measure the same.
 */
export const rowBox = {
  display: "flex",
  alignItems: "center",
  gap: tokens.space.sm,
  boxSizing: "border-box",
  minHeight: tokens.size.control,
  paddingBlock: tokens.space.xs,
  paddingInline: tokens.space.md,
  borderInlineStart: `${tokens.space.xxs} solid transparent`,
} as const;

/** The list item. Rows are separated by a hairline, never a border box. */
export const listRow = style({
  margin: 0,
  padding: 0,
  listStyle: "none",
  selectors: {
    "& + &": { borderBlockStart: `1px solid ${tokens.color.hairline}` },
  },
});

/**
 * The row body: a full-width button. Selection adds the selected-row tint and
 * an accent edge at its start here, and a check icon in the markup, so it never
 * relies on color. Under forced colors the tint is `Canvas` and the edge
 * `Highlight`, which carries the selection.
 */
export const row = primitiveRecipe({
  base: {
    border: "none",
    ...rowBox,
    width: "100%",
    margin: 0,
    backgroundColor: "transparent",
    color: tokens.color.text,
    fontFamily: tokens.type.family,
    fontWeight: tokens.type.weight.regular,
    fontSize: tokens.type.body.size,
    lineHeight: tokens.type.body.lineHeight,
    letterSpacing: tokens.type.body.tracking,
    textAlign: "start",
    cursor: "pointer",
    selectors: {
      "&:focus-visible": focusRingStyle,
      "&:active": { backgroundColor: tokens.color.hairline },
    },
    "@media": {
      "(hover: hover)": {
        selectors: {
          "&:hover": { backgroundColor: tokens.color.hairline },
        },
      },
      // Forced colors would draw every row's clear edge in the text color.
      "(forced-colors: active)": { borderInlineStartColor: "Canvas" },
    },
  },
  variants: {
    selected: {
      true: {
        backgroundColor: tokens.color.selectedRow,
        borderInlineStartColor: tokens.color.accent,
        selectors: {
          "&:active": { backgroundColor: tokens.color.selectedRow },
        },
        "@media": {
          "(hover: hover)": {
            selectors: {
              "&:hover": { backgroundColor: tokens.color.selectedRow },
            },
          },
          "(forced-colors: active)": { borderInlineStartColor: "Highlight" },
        },
      },
      false: {},
    },
  },
  defaultVariants: { selected: false },
});

/** Wraps the label and secondary text so they stack and take the free width. */
export const text = style({
  display: "flex",
  flexDirection: "column",
  flex: "1 1 auto",
  minWidth: 0,
});

/** The secondary line under the label. */
export const secondary = style({
  color: tokens.color.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/** The selected check. */
export const check = style({ color: tokens.color.accent });
