// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import { globalStyle, style } from "@vanilla-extract/css";
import { bottomRowMaxBlockSize } from "../../chrome/bottomRowCap.css";
import { scrollFade } from "../../chrome/scrollFade.css";

/**
 * The private element's own box, which has no layout of its own: the landmark
 * inside it is laid out as a child of the slot the toolbar sits in.
 */
export const elementHost = style({ display: "contents" });

/** The outer box, measured for the edge it publishes. The slot places it. */
export const root = style({
  width: "100%",
  minWidth: 0,
});

/**
 * The toolbar surface. It holds the cap (`bottomRowMaxBlockSize`) and the
 * shadow; the controls scroll in {@link scroller} inside it, because a fade
 * mask on the surface would cut the shadow away.
 */
export const toolbar = style({
  display: "flex",
  flexDirection: "column",
  maxBlockSize: bottomRowMaxBlockSize,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
});

/**
 * The toolbar's rows, scrolling inside the surface when the cap is reached.
 * The scrollbar is hidden, as the end stack's is, and the fade at the end that
 * has more tells a person to scroll.
 */
export const scroller = style([
  scrollFade,
  {
    display: "flex",
    flexDirection: "column",
    gap: tokens.space.xs,
    padding: tokens.space.xs,
    minBlockSize: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    scrollbarWidth: "none",
    selectors: {
      "&::-webkit-scrollbar": { display: "none" },
    },
    "@media": {
      // A landscape phone has width to spare and little height, so the shape
      // switch and its readout sit beside the buttons.
      "(max-height: 520px) and (min-width: 640px)": {
        display: "grid",
        gridTemplateColumns: "minmax(0, 6fr) minmax(0, 5fr)",
        columnGap: tokens.space.sm,
        alignItems: "center",
      },
    },
  },
]);

/** The shape switch row. On a landscape phone it takes the first column. */
export const modesRow = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: tokens.space.xs,
  "@media": {
    "(max-height: 520px) and (min-width: 640px)": { gridColumn: 1, gridRow: 1 },
  },
});

/** The buttons row. On a landscape phone it takes the second column, beside the shape switch. */
export const actionsRow = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "flex-start",
  gap: tokens.space.xs,
  "@media": {
    "(max-height: 520px) and (min-width: 640px)": {
      gridColumn: 2,
      gridRow: "1 / span 2",
    },
  },
});

/** The mode switch takes the free width of its row. */
export const modes = style({
  flex: "1 1 auto",
  flexWrap: "wrap",
  minWidth: 0,
});

// Four options and their check mark have to fit a 320 px screen. An option
// never shrinks below its own word, so at a large text size, or in a longer
// language, the row wraps onto a second line instead of the words overlapping.
globalStyle(`${modes} [role="radio"]`, {
  flex: "1 1 auto",
  minInlineSize: "min-content",
  paddingInline: tokens.space.xs,
  gap: tokens.space.xxs,
});

/**
 * The shape's name, with its measures on the line below. Figures keep their
 * width as they change. The two lines are reserved from the start, so the
 * toolbar, and the bottom slots that ride above it, do not move when the
 * first measure appears, however wide the text is (a measure that cannot
 * wrap beside the name would otherwise drop to a second line of its own).
 */
export const readout = style({
  margin: 0,
  minBlockSize: `calc(${tokens.type.small.size} * ${tokens.type.small.lineHeight} + ${tokens.type.large.size} * ${tokens.type.large.lineHeight})`,
  "@media": {
    "(max-height: 520px) and (min-width: 640px)": { gridColumn: 1, gridRow: 2 },
  },
  paddingInline: tokens.space.xs,
  display: "flex",
  flexDirection: "column",
  fontVariantNumeric: "tabular-nums",
});

/** The shape's name. */
export const status = style({
  color: tokens.color.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/** The measures of the shape, larger than its name. */
export const measure = style({
  fontSize: tokens.type.large.size,
  lineHeight: tokens.type.large.lineHeight,
  letterSpacing: tokens.type.large.tracking,
  fontWeight: tokens.type.weight.semibold,
});

/** The icon buttons, and the primary button at the end. */
export const actions = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: tokens.space.xxs,
});

// The buttons and the primary button wrap together, so the labelled buttons
// take two short rows on a phone, not three.
globalStyle(`${actionsRow} > ${actions}`, { display: "contents" });

// The primary button is the last of them, and rests at the end of its row.
globalStyle(`${actionsRow} > :last-child`, { marginInlineStart: "auto" });

/**
 * The primary button's label. Its other state's label (`data-reserve`) is
 * laid out as an invisible, zero-height line beneath it, so the button is as
 * wide as the longer of the two in both states, whatever the language.
 */
export const primaryLabel = style({
  display: "inline-flex",
  flexDirection: "column",
  alignItems: "center",
  selectors: {
    "&::after": {
      content: "attr(data-reserve)",
      blockSize: 0,
      overflow: "hidden",
      visibility: "hidden",
    },
  },
});

/** The group of controls for the selected shape. */
export const group = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xxs,
  margin: 0,
  minWidth: 0,
  padding: 0,
  paddingBlockStart: tokens.space.xs,
  border: 0,
  borderBlockStart: `1px solid ${tokens.color.hairline}`,
  "@media": {
    "(max-height: 520px) and (min-width: 640px)": { gridColumn: "1 / -1" },
  },
});

/** The name of the group: which shape and which point. */
export const groupLabel = style({
  margin: 0,
  padding: 0,
  paddingInline: tokens.space.xs,
  color: tokens.color.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/** What is wrong with the selected shape, with an icon so it never rests on colour. */
export const issue = style({
  "@media": {
    "(max-height: 520px) and (min-width: 640px)": { gridColumn: 1 },
  },
  display: "flex",
  alignItems: "flex-start",
  gap: tokens.space.xs,
  margin: 0,
  paddingInline: tokens.space.xs,
  color: tokens.color.danger,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/** The instruction line. It gives way on a short screen, where the toolbar must stay small. */
export const hint = style({
  margin: 0,
  paddingInline: tokens.space.xs,
  paddingBlockEnd: tokens.space.xxs,
  color: tokens.color.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
  "@media": {
    "(max-height: 640px)": { display: "none" },
  },
});

/** Why a point button does nothing now. It takes a row of its own under the buttons. */
export const reason = style([groupLabel, { flexBasis: "100%" }]);
