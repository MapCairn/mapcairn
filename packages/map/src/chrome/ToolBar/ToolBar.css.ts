// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { globalStyle, style } from "@vanilla-extract/css";
import { bottomRowMaxBlockSize } from "../bottomRowCap.css";
import { CHROME_CONTAINER, PILL_COMMANDS_MIN_WIDTH } from "../commandsRoom";
import {
  cueClearanceSelectors,
  MORE_CUE_OVERLAP,
  moreCueInFlow,
} from "../moreCue.css";
import { scrollFade } from "../scrollFade.css";

const notDisabled = ':not([aria-disabled="true"])';

/**
 * The bar: one floating surface (the surface classes come from the template)
 * that holds the shadow and the height cap. Along the bottom edge the cap is
 * the draw toolbar's, so at large text the bar never takes the room the end
 * stack needs and its buttons scroll in {@link barScroller} instead. The panel
 * layout has no end stack under it, so its cap is the slot's cell.
 */
export const bar = style({
  display: "flex",
  flexDirection: "column",
  boxSizing: "border-box",
  maxBlockSize: bottomRowMaxBlockSize,
  selectors: {
    // The slot caps the panel layout's bar at its cell, so the surface only
    // has to be allowed to shrink to it.
    '[data-layout="panel"] &': { maxBlockSize: "none", minBlockSize: 0 },
  },
});

/**
 * One button of the bar: the icon above its label, at least the 48 px control
 * height and never narrower than its longest word, so a word is not split; the
 * label wraps on its spaces when it must. The buttons of a row are equal
 * columns, so the icons sit at an even pitch and the open tool's tint is the
 * same width whichever tool it is; a button whose longest word needs more than
 * its share takes that, and the bar wraps to another row when the words do not
 * fit, so no per-language width is assumed. The open tool is tinted and its
 * label underlined (see `barLabel`) so that it reads without colour.
 */
export const barButton = style({
  display: "flex",
  flex: "1 1 0",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: tokens.space.xxs,
  boxSizing: "border-box",
  minHeight: tokens.size.control,
  minInlineSize: "min-content",
  margin: 0,
  paddingBlock: tokens.space.xxs,
  paddingInline: tokens.space.xxs,
  border: "none",
  borderRadius: tokens.radius.inner,
  backgroundColor: "transparent",
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  fontWeight: tokens.type.weight.semibold,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
  cursor: "pointer",
  transition: `transform ${tokens.motion.duration.fast} ${tokens.motion.easing}`,
  selectors: {
    "&:focus-visible": focusRingStyle,
    [`&:active${notDisabled}`]: { transform: "scale(0.98)" },
    '&[aria-expanded="true"], &[aria-pressed="true"]': {
      backgroundColor: tokens.colour.accentTint,
      color: tokens.colour.accent,
    },
  },
  "@media": {
    "(hover: hover)": {
      selectors: {
        "&:hover": { backgroundColor: tokens.colour.hairline },
        '&:hover[aria-expanded="true"], &:hover[aria-pressed="true"]': {
          backgroundColor: tokens.colour.accentTint,
        },
      },
    },
  },
});

/**
 * The Commands button of a bar whose search pill draws one too. It shows only
 * where the chrome is too narrow for the pill's (see `commandsRoom`), so there
 * is one Commands button on the screen at every width.
 */
export const commandsLeftOutWhenWide = style({
  "@container": {
    [`${CHROME_CONTAINER} (width >= ${PILL_COMMANDS_MIN_WIDTH})`]: {
      display: "none",
    },
  },
});

/** The words of a button. They wrap on a space and, only if one word is longer than the button, inside it. */
export const barLabel = style({
  maxWidth: "100%",
  textAlign: "center",
  overflowWrap: "break-word",
  selectors: {
    // An open tool is underlined as well as tinted, so it reads without
    // colour, and in forced colours, which keep text decoration.
    [`${barButton}[aria-expanded="true"] &, ${barButton}[aria-pressed="true"] &`]:
      {
        textDecoration: "underline",
        textDecorationThickness: tokens.space.xxs,
        textUnderlineOffset: tokens.space.xxs,
      },
  },
});

/**
 * The buttons of the bar. They share the row and grow to fill it as equal
 * columns, and a button that no longer fits goes to the next row, so a
 * long label, a narrow screen or large text never cuts a label or draws one
 * over another. Past the surface's cap the rows scroll, with the scrollbar
 * hidden and the fade at the end that has more (`scrollFade`), because a mask on
 * the surface would cut its shadow away.
 */
export const barScroller = style([
  scrollFade,
  {
    display: "flex",
    flexWrap: "wrap",
    gap: tokens.space.xs,
    padding: tokens.space.xxs,
    boxSizing: "border-box",
    minBlockSize: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    scrollbarWidth: "none",
    selectors: {
      "&::-webkit-scrollbar": { display: "none" },
      ...cueClearanceSelectors,
    },
  },
]);

/**
 * The cue under the bar's scroller. Along the bottom edge it takes its own row,
 * so it covers no button. In the panel layout the bar has only the room of its
 * grid cell, on a short screen at large text, where one whole row of buttons
 * must fit: there the cue lies over the foot of the scroller, and is gone once
 * the end is in view.
 */
export const barMoreCue = style([
  moreCueInFlow,
  {
    selectors: {
      '[data-layout="panel"] &': { marginBlockStart: MORE_CUE_OVERLAP },
      '[data-layout="panel"] [data-scroll-more="above"] + &': {
        display: "none",
      },
    },
  },
]);

// The icon above a label. The shared icon is a fixed 24 px, which beside a
// label that grows with the text size reads as a speck at 200%; here it is half
// the control height, which is 24 px at the default text size and grows with
// the label. The element selector outranks the shared icon class, and the
// server skeleton draws the same markup, so it gets the same size.
globalStyle(`${barButton} > svg`, {
  width: `calc(${tokens.size.control} / 2)`,
  height: `calc(${tokens.size.control} / 2)`,
});

// Last in the file: a style added earlier renumbers the class names after it,
// which the server skeleton shares.
/** The element's own box: none, so its section is laid out as the slot's child. */
export const elementHost = style({ display: "contents" });
