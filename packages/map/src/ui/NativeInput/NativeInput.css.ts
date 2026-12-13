// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** A native input or select, as tall as every other control and as round as the segmented controls beside it. */
export const nativeInput = style({
  boxSizing: "border-box",
  minHeight: tokens.size.minTarget,
  paddingInline: tokens.space.sm,
  border: `1px solid ${tokens.colour.controlBoundary}`,
  borderRadius: tokens.radius.control,
  backgroundColor: tokens.colour.surfaceRaised,
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  fontWeight: tokens.type.weight.regular,
  fontSize: tokens.type.large.size,
  lineHeight: tokens.type.large.lineHeight,
  fontVariantNumeric: "tabular-nums",
  selectors: {
    "&:focus-visible": focusRingStyle,
    "&:disabled": { opacity: 0.5 },
  },
});

/** The room a select keeps at its end for its caret: the caret's width and a gap on each side. */
const CARET_ROOM = `calc(${tokens.size.icon} + ${tokens.space.sm} * 2)`;

/**
 * A native select drawn like {@link nativeInput} with the browser's own arrow
 * taken off, so a caret of the icon set can sit inside the padding instead of
 * against the edge. Put it in a {@link nativeSelectField}.
 */
export const nativeSelect = style([
  nativeInput,
  {
    appearance: "none",
    gridArea: "1 / 1",
    width: "100%",
    paddingInlineEnd: CARET_ROOM,
    textOverflow: "ellipsis",
  },
]);

/** The box a select and its caret share, as one grid cell, so the caret lies over the select's end. */
export const nativeSelectField = style({ display: "grid" });

/** The caret over the end of a select. It takes no press, so a tap lands on the select, and it dims with a disabled select. */
export const nativeSelectCaret = style({
  gridArea: "1 / 1",
  justifySelf: "end",
  alignSelf: "center",
  marginInlineEnd: tokens.space.sm,
  pointerEvents: "none",
  color: tokens.colour.text,
  selectors: {
    [`${nativeSelectField}:has(select:disabled) &`]: { opacity: 0.5 },
  },
});
