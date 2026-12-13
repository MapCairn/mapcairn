// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import { globalStyle, style } from "@vanilla-extract/css";
import { BOTTOM_ROW_MAX_SCREEN_SHARE_CSS } from "../../chrome/bottomRowCap";
import { roomForRestOfChrome } from "../../chrome/bottomRowCap.css";
import { CHROME_CONTAINER } from "../../chrome/commandsRoom";
import {
  cueClearanceSelectors,
  MORE_CUE_ROOM,
  moreCueInFlow,
} from "../../chrome/moreCue.css";
import { scrollFade } from "../../chrome/scrollFade.css";
import { fixedCompactTarget, fixedTarget } from "../../ui/fixedTarget";

/**
 * The private element's own box, which has no layout of its own: the landmark
 * inside it is laid out as a child of the slot the toolbar sits in.
 */
export const elementHost = style({ display: "contents" });

/**
 * The chrome width, in `em` of its text size, below which the toolbar fills
 * the width between the screen insets instead of keeping its own width: a
 * phone, and a larger screen at large text, in the bottom-sheet layout.
 */
const PHONE_WIDTH = "30em";

/** The outer box, measured for the edge it publishes. The slot places it. */
export const root = style({
  width: "100%",
  minWidth: 0,
  selectors: {
    // In the panel layout the toolbar sits beside the side panel and keeps
    // the width its slot gives it, however large the text makes `em`.
    '[data-layout="sheet"] &': {
      "@container": {
        // On a phone the toolbar spans the room the chrome has between its
        // insets, like the bar and the sheet. `cqw` is the chrome's content
        // box, which already excludes the insets and the safe area.
        [`${CHROME_CONTAINER} (width < ${PHONE_WIDTH})`]: { width: "100cqw" },
      },
    },
  },
});

/**
 * The most the toolbar may take so that it never covers the map centre, where
 * Add point at map centre puts its point: the top half of the screen, less the
 * inset the toolbar rests above the bottom edge and a step of clear map for the
 * crosshair's arms.
 */
const aboveMapCentre = `calc(${BOTTOM_ROW_MAX_SCREEN_SHARE_CSS} - ${tokens.space.inset} - ${tokens.space.md})`;

/** The readout's two lines, name and measures, which are reserved from the start. */
const readoutLines = `calc(${tokens.type.small.size} * ${tokens.type.small.lineHeight} + ${tokens.type.large.size} * ${tokens.type.large.lineHeight})`;

/** A button's border, a pixel above and below. */
const buttonBorders = "2px";

/**
 * The height of one button: the fixed target size, or its one line of text in
 * its padding and 1 px border where that is taller, which it is at large text.
 */
const buttonBlockSize = `max(${fixedTarget}, calc(${tokens.type.body.size} * ${tokens.type.body.lineHeight} + ${tokens.space.xs} * 2 + ${buttonBorders}))`;

/** The footer's height: the primary button in its padding. Its hairline is an inset shadow and takes no room. It is one line whatever the text, so the floor below is exact. */
const footerRoom = `calc(${buttonBlockSize} + ${tokens.space.xs} * 2)`;

/** The surface's border, a pixel above and below, which the height cap includes. */
const surfaceBorders = "2px";

/** The least the toolbar needs: one row of controls and the cue under it above the footer, whatever the screen. */
const floorBlockSize = `calc(${buttonBlockSize} + ${tokens.space.xs} * 2 + ${MORE_CUE_ROOM} + ${footerRoom} + ${surfaceBorders})`;

/**
 * The toolbar's height cap: the room below the map centre, or less on a screen
 * so short, or text so large, that the end stack would be left without room
 * for a button. Beyond it the controls, the readout and what is wrong with the
 * shape scroll inside the toolbar, and the primary button, which stays put,
 * is always in view. The floor keeps one row above the footer whatever the
 * screen.
 */
const maxBlockSize = `max(${floorBlockSize}, min(${aboveMapCentre}, calc(100dvh - (${roomForRestOfChrome}))))`;

/** A screen so short that the instruction line gives way and the rows sit closer. */
const shortScreen = "(max-height: 640px)";

/** A landscape phone has width to spare and little height, so the footer sits beside the controls. */
const landscape = "(max-height: 520px) and (min-width: 640px)";

/**
 * The toolbar surface. It holds the cap and the shadow; the controls scroll in
 * {@link scroller} inside it, because a fade mask on the surface would cut the
 * shadow away, and the {@link footer} stays below them.
 */
export const toolbar = style({
  display: "flex",
  flexDirection: "column",
  maxBlockSize,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  "@media": {
    [landscape]: { flexDirection: "row" },
  },
});

/**
 * The toolbar's controls, scrolling inside the surface when the cap is
 * reached. The scrollbar is hidden, as the end stack's is, and the fade at the
 * end that has more tells a person to scroll.
 */
export const scroller = style([
  scrollFade,
  {
    display: "flex",
    flexDirection: "column",
    flex: "1 1 auto",
    gap: tokens.space.xs,
    padding: tokens.space.xs,
    minBlockSize: 0,
    minInlineSize: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    scrollbarWidth: "none",
    selectors: {
      "&::-webkit-scrollbar": { display: "none" },
      ...cueClearanceSelectors,
    },
    "@media": {
      // The rows sit closer on a short screen, where the cap leaves room for
      // little more than the header, the shape switch and the buttons, so a
      // phone about as tall as the product captures shows all of them.
      [shortScreen]: { gap: tokens.space.xxs, padding: tokens.space.xxs },
      // Beside the footer there is no cue, so nothing needs clearing.
      [landscape]: {
        selectors: {
          '&[data-scroll-more="below"], &[data-scroll-more="both"]': {
            scrollPaddingBlockEnd: tokens.space.md,
          },
        },
      },
    },
  },
]);

/**
 * The cue that more of the controls is below, between the scroller and the
 * footer. Beside the footer, on a landscape screen, there is no edge for it to
 * sit on, so the fade alone says it.
 */
export const moreCueBelow = style([
  moreCueInFlow,
  {
    "@media": {
      [landscape]: {
        selectors: {
          "[data-scroll-more] + &": { display: "none" },
        },
      },
    },
  },
]);

// The buttons and the shape switch stop growing with the text at the 48 px
// control size (the switch at the 44 px compact size), and take the height of their own words where that is more, so
// at 200% on a small phone more of the toolbar is in view.
globalStyle(`${toolbar} button`, { minHeight: fixedTarget });
globalStyle(`${toolbar} [role="radio"]`, { minHeight: fixedCompactTarget });

/** The toolbar's icon-only buttons, which are as wide as they are high and drawn like its secondary buttons. */
export const iconTarget = style({
  width: fixedTarget,
  height: fixedTarget,
  // The same box as the secondary buttons beside it (Undo), so the icon-only
  // actions do not read as disabled next to it.
  border: `1px solid ${tokens.colour.controlBoundary}`,
  borderRadius: tokens.radius.control,
  backgroundColor: tokens.colour.surfaceRaised,
});

/** The shape switch row. */
export const modesRow = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: tokens.space.xs,
});

/**
 * The chrome width, in `em` of its text size, from which the four options sit
 * in one row: wide enough for a long word (Oppervlakte, in a translation, say, with the check mark) and the toolbar's padding
 * and the screen inset. `text-size.spec.ts` holds every row to the same number
 * of words in English and in the expanded test language, so a longer label that no longer fits shows there.
 */
const SWITCH_ROW_MIN_WIDTH = "20.5em";

/**
 * The chrome width, in `em`, from which the options sit two beside two: the
 * longest columns (Lyn and Sirkel, then Oppervlakte and Punt) fit. Below it the
 * options sit one under another.
 */
const SWITCH_PAIRS_MIN_WIDTH = "10.5em";

/**
 * The mode switch takes the free width of its row. Its options are one row of
 * four where that fits, two rows of two where it does not, and a column of
 * four below that, so no word is ever left alone on a row. The columns are as
 * wide as their longest word and share what is left, so the widths above are
 * what the longest words need, whatever the language.
 */
export const modes = style({
  flex: "1 1 auto",
  minWidth: 0,
  selectors: {
    // The element sets the role, which makes this outrank the group's own flex layout.
    '&[role="radiogroup"]': {
      display: "grid",
      gridTemplateColumns: "1fr",
    },
  },
  "@container": {
    [`${CHROME_CONTAINER} (width >= ${SWITCH_PAIRS_MIN_WIDTH})`]: {
      selectors: {
        '&[role="radiogroup"]': { gridTemplateColumns: "repeat(2, auto)" },
      },
    },
    [`${CHROME_CONTAINER} (width >= ${SWITCH_ROW_MIN_WIDTH})`]: {
      selectors: {
        '&[role="radiogroup"]': { gridTemplateColumns: "repeat(4, auto)" },
      },
    },
  },
});

// An option never shrinks below its own word.
globalStyle(`${modes} [role="radio"]`, {
  minInlineSize: "min-content",
  paddingInline: tokens.space.xxs,
  gap: tokens.space.xxs,
});

/**
 * What is always in view below the controls: the primary button, across the
 * toolbar. A hairline sets it apart from the controls that scroll above it.
 */
export const footer = style({
  display: "flex",
  flex: "none",
  padding: tokens.space.xs,
  boxShadow: `inset 0 1px 0 ${tokens.colour.hairline}`,
  "@media": {
    [landscape]: {
      flex: "0 1 38%",
      minInlineSize: 0,
      alignItems: "center",
      boxShadow: "none",
      borderInlineStart: `1px solid ${tokens.colour.hairline}`,
    },
  },
});

// The primary button takes the footer's whole width, so it is the same target
// whatever its label.
globalStyle(`${footer} button`, { flex: "1 1 auto" });

/** The readout, with the button that opens the list of shapes at its end. */
export const header = style({
  display: "flex",
  alignItems: "center",
  gap: tokens.space.xs,
});

// The Shapes button gives the readout the width a measure such as "6.9 ha ·
// 1.21 km" needs at 150 percent text on a phone, so it stays on one line and the
// toolbar keeps its height; the target is as high and wide as ever.
globalStyle(`${header} > button`, { paddingInline: tokens.space.xs });

/**
 * The shape's name, with its measures on the line below. Figures keep their
 * width as they change. The two lines are reserved from the start, so the
 * toolbar, and the bottom slots that ride above it, do not move when the
 * first measure appears.
 */
export const readout = style({
  margin: 0,
  flex: "1 1 0",
  minInlineSize: 0,
  minBlockSize: readoutLines,
  display: "flex",
  flexDirection: "column",
  // The two lines are reserved, so a status alone sits in the middle of them,
  // level with the Shapes button.
  justifyContent: "center",
  fontVariantNumeric: "tabular-nums",
});

/** The shape's name. */
export const status = style({
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/**
 * The comma that joins the name to the measures for a screen reader. It stays
 * in the text flow and is only drawn clear, because an absolutely positioned
 * one is read as a separate element and gets a space before it.
 */
export const joiner = style({ color: "transparent", userSelect: "none" });

/** The measures of the shape, larger than its name. */
export const measure = style({
  fontSize: tokens.type.large.size,
  lineHeight: tokens.type.large.lineHeight,
  letterSpacing: tokens.type.large.tracking,
  fontWeight: tokens.type.weight.semibold,
});

/** The buttons of a row. */
export const actions = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: tokens.space.xxs,
});

// The row's four buttons are close to the width of a phone in a long language,
// where one more would wrap onto a row of its own and cost a whole row of
// height. A little less padding at their sides keeps them on one row; the
// targets stay as high and wide as ever.
globalStyle(`${actions} > button`, { paddingInline: tokens.space.xs });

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
  borderBlockStart: `1px solid ${tokens.colour.hairline}`,
});

/** The line above a path's buttons: which point is selected, or why they do nothing yet. */
export const caption = style({
  margin: 0,
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/** What is wrong with the selected shape, with an icon so it never rests on colour. */
export const issue = style({
  display: "flex",
  alignItems: "flex-start",
  gap: tokens.space.xs,
  margin: 0,
  color: tokens.colour.danger,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/** The instruction line. It gives way on a short screen, where the toolbar must stay small. */
export const hint = style({
  margin: 0,
  paddingBlockEnd: tokens.space.xxs,
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
  "@media": {
    [shortScreen]: { display: "none" },
  },
});
