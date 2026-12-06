// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import { globalStyle, style } from "@vanilla-extract/css";
import { scrollFade } from "../../chrome/scrollFade.css";
import { TOOLBAR_MAX_SCREEN_SHARE_CSS } from "./toolbarCap";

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
 * What the rest of the chrome needs on a screen with the toolbar open, in the
 * same units it is drawn in, so it grows with the text size: the screen inset
 * above and below, the search pill and one end stack button (a control each),
 * the credits button, the three gaps between the rows (search, end stack,
 * credits, toolbar) and the end stack's own padding. Whatever is left over is
 * the most the toolbar can have while the end stack keeps room for one button.
 */
const roomForRestOfChrome = [
  `2 * ${tokens.space.inset}`,
  `2 * ${tokens.size.control}`,
  tokens.size.minTarget,
  `3 * ${tokens.space.sm}`,
  `2 * ${tokens.space.xs}`,
].join(" + ");

/**
 * The most the toolbar may take so that it never covers the map centre, where
 * Add point at map centre puts its point: the top half of the screen, less the
 * inset the toolbar rests above the bottom edge and a step of clear map for the
 * crosshair's arms.
 */
const aboveMapCentre = `calc(${TOOLBAR_MAX_SCREEN_SHARE_CSS} - ${tokens.space.inset} - ${tokens.space.md})`;

/** The readout's two lines, name and measures, which are reserved from the start. */
const readoutLines = `calc(${tokens.type.small.size} * ${tokens.type.small.lineHeight} + ${tokens.type.large.size} * ${tokens.type.large.lineHeight})`;

/** The footer's height: the taller of the readout and the primary button, in its padding and under its hairline. */
const footerRoom = `calc(max(${readoutLines}, ${tokens.size.control}) + ${tokens.space.xs} * 2 + 1px)`;

/** The issue line's own cap, three lines of small text, past which it scrolls. */
const issueRoom = `calc(${tokens.type.small.size} * ${tokens.type.small.lineHeight} * 3)`;

/** The least the toolbar needs: one row of controls above the footer, whatever the screen. */
const floorBlockSize = `calc(${tokens.size.control} + ${tokens.space.xs} * 2 + ${footerRoom})`;

/**
 * The toolbar's height cap: the room below the map centre, or less on a screen
 * so short, or text so large, that the end stack would be left without room
 * for a button. Beyond it the controls scroll inside the toolbar, and the
 * readout and the primary button, which stay put, are always in view. The
 * floor keeps one row of controls showing above the footer whatever the
 * screen, and grows by the issue line when there is one.
 */
const maxBlockSize = `max(${floorBlockSize}, min(${aboveMapCentre}, calc(100dvh - (${roomForRestOfChrome}))))`;

/** The same cap with room for the issue line in its floor. */
const maxBlockSizeWithIssue = `max(calc(${floorBlockSize} + ${issueRoom}), min(${aboveMapCentre}, calc(100dvh - (${roomForRestOfChrome}))))`;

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
  selectors: {
    "&[data-has-issue]": { maxBlockSize: maxBlockSizeWithIssue },
  },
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
    },
  },
]);

/** The shape switch row. */
export const modesRow = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: tokens.space.xs,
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
 * What is always in view below the controls: what is drawn and its measures,
 * with the primary button beside them, and what is wrong with it above. A
 * hairline sets it apart from the controls that scroll above it.
 */
export const footer = style({
  display: "flex",
  flexDirection: "column",
  flex: "none",
  gap: tokens.space.xs,
  padding: tokens.space.xs,
  borderBlockStart: `1px solid ${tokens.color.hairline}`,
  "@media": {
    [landscape]: {
      flex: "0 1 38%",
      minInlineSize: 0,
      justifyContent: "center",
      borderBlockStart: 0,
      borderInlineStart: `1px solid ${tokens.color.hairline}`,
    },
  },
});

/** The readout and the primary button on one row. */
export const summary = style({
  display: "flex",
  alignItems: "center",
  gap: tokens.space.xs,
  "@media": {
    [landscape]: { flexDirection: "column", alignItems: "stretch" },
  },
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
  flex: "1 1 0",
  minInlineSize: 0,
  minBlockSize: readoutLines,
  paddingInline: tokens.space.xs,
  display: "flex",
  flexDirection: "column",
  fontVariantNumeric: "tabular-nums",
  "@media": {
    [landscape]: { flex: "none" },
  },
});

/**
 * The shape's name, on one line that is cut short rather than wrapped, so the
 * footer, which never scrolls, stays two lines tall at any text size.
 */
export const status = style({
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  color: tokens.color.textMuted,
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

/** The measures of the shape, larger than its name and on one line too. */
export const measure = style({
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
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
});

/** The line above a path's buttons: which point is selected, or why they do nothing yet. */
export const caption = style({
  margin: 0,
  paddingInline: tokens.space.xs,
  color: tokens.color.textMuted,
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
  maxBlockSize: issueRoom,
  overflowY: "auto",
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
