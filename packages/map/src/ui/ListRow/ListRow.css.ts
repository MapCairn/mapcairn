// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";
import { primitiveRecipe } from "../primitiveRecipe";

/** The list item. Rows are separated by a hairline, never a border box. */
export const listRow = style({
  margin: 0,
  padding: 0,
  listStyle: "none",
  selectors: {
    "& + &": { borderBlockStart: `1px solid ${tokens.colour.hairline}` },
  },
});

/**
 * The row body: a full-width button. Selection adds the selected-row tint and
 * an accent edge at its start here, and a check icon in the markup, so it never
 * relies on colour. Under forced colours the tint is `Canvas` and the edge
 * `Highlight`, which carries the selection.
 */
export const row = primitiveRecipe({
  base: {
    display: "flex",
    alignItems: "center",
    gap: tokens.space.sm,
    boxSizing: "border-box",
    width: "100%",
    minHeight: tokens.size.control,
    margin: 0,
    paddingBlock: tokens.space.xs,
    paddingInline: tokens.space.md,
    border: "none",
    borderInlineStart: `${tokens.space.xxs} solid transparent`,
    backgroundColor: "transparent",
    color: tokens.colour.text,
    fontFamily: tokens.type.family,
    fontWeight: tokens.type.weight.regular,
    fontSize: tokens.type.body.size,
    lineHeight: tokens.type.body.lineHeight,
    letterSpacing: tokens.type.body.tracking,
    textAlign: "start",
    cursor: "pointer",
    selectors: {
      "&:focus-visible": focusRingStyle,
      "&:active": { backgroundColor: tokens.colour.hairline },
    },
    "@media": {
      "(hover: hover)": {
        selectors: {
          "&:hover": { backgroundColor: tokens.colour.hairline },
        },
      },
      // Forced colours would draw every row's clear edge in the text colour.
      "(forced-colors: active)": { borderInlineStartColor: "Canvas" },
    },
  },
  variants: {
    selected: {
      true: {
        backgroundColor: tokens.colour.selectedRow,
        borderInlineStartColor: tokens.colour.accent,
        selectors: {
          "&:active": { backgroundColor: tokens.colour.selectedRow },
        },
        "@media": {
          "(hover: hover)": {
            selectors: {
              "&:hover": { backgroundColor: tokens.colour.selectedRow },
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
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/** The selected check. */
export const check = style({ color: tokens.colour.accent });
