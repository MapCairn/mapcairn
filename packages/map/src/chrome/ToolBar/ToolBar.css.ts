// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRing, tokens } from "@mapcairn/theme";
import { globalStyle, style } from "@vanilla-extract/css";
import { bottomRowMaxBlockSize } from "../bottomRowCap.css";
import { cueClearanceSelectors } from "../moreCue.css";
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
 * label wraps on its spaces when it must. The side padding is small so that the
 * longest Afrikaans label (Aanwysings) fits a third of a 320 px bar with room to
 * spare, whatever the font's metrics. The open tool
 * is tinted and its label underlined (see `barLabel`) so that it reads without colour.
 */
export const barButton = style({
  display: "flex",
  flex: "1 1 auto",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: tokens.space.xxs,
  boxSizing: "border-box",
  minHeight: tokens.size.control,
  margin: 0,
  paddingBlock: tokens.space.xxs,
  paddingInline: tokens.space.xxs,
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
 * The buttons of the bar. They share the row and grow to fill it, each as wide
 * as its label, and a button that no longer fits goes to the next row, so a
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

/** A device whose only pointer is a finger: no hover, a coarse pointer. */
const touchDevice = "(hover: none) and (pointer: coarse)";

/**
 * The Commands button. A touch device has no shortcut to name and a phone has
 * no room for a fifth label, so the button is not drawn there and the four
 * tools share one row. The palette stays on the keyboard shortcut.
 */
export const barCommandsButton = style({
  "@media": { [touchDevice]: { display: "none" } },
});

// With a pointer that can hover, five buttons go three to a row, then two, at
// every width. Whether five fit on one row of a phone depends on the font and
// the text size, so the row they landed on would change with the page's own
// styles. The buttons do not grow past their third, and the rows are centred,
// so the second row's two sit under the gaps of the first row's three. A touch
// device draws four buttons, which share one row.
globalStyle(`${barScroller}:has(> :nth-child(5))`, {
  "@media": { [`not all and ${touchDevice}`]: { justifyContent: "center" } },
});
globalStyle(`${barScroller}:has(> :nth-child(5)) > *`, {
  "@media": {
    [`not all and ${touchDevice}`]: {
      flexGrow: 0,
      flexBasis: `calc((100% - 2 * ${tokens.space.xs}) / 3)`,
    },
  },
});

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
