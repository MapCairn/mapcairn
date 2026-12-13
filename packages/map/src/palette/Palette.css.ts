// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";
import { moreCue } from "../chrome/moreCue.css";
import { safeArea } from "../chrome/safeArea";
import { fixedCompactTarget } from "../ui/fixedTarget";

/**
 * The private element that holds the dialog adds no box of its own, so the
 * dialog's own box is the only one.
 */
export const elementHost = style({ display: "contents" });

/**
 * The dialog: a transparent box over the whole viewport, in the top layer.
 * `display` is set only while it is open, because setting it unconditionally
 * would override the closed state. The scrim and the panel are inside it, so
 * the scrim comes from a token and not from `::backdrop`, which does not
 * reliably inherit custom properties. Nothing animates, so there is no motion
 * for `prefers-reduced-motion` to switch off.
 */
export const dialog = style({
  position: "fixed",
  inset: 0,
  boxSizing: "border-box",
  width: "100%",
  height: ["100%", "100dvh"],
  maxWidth: "none",
  maxHeight: "none",
  margin: 0,
  padding: 0,
  border: "none",
  backgroundColor: "transparent",
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  overflow: "hidden",
  overscrollBehavior: "contain",
  selectors: {
    "&[open]": {
      display: "flex",
      alignItems: "flex-start",
      justifyContent: "center",
      paddingBlockStart: `max(${tokens.space.xl}, ${safeArea.top})`,
      paddingBlockEnd: `max(${tokens.space.md}, ${safeArea.bottom})`,
      paddingInlineStart: `max(${tokens.space.inset}, ${safeArea.ltr.start})`,
      paddingInlineEnd: `max(${tokens.space.inset}, ${safeArea.ltr.end})`,
    },
    '[dir="rtl"] &[open]': {
      paddingInlineStart: `max(${tokens.space.inset}, ${safeArea.rtl.start})`,
      paddingInlineEnd: `max(${tokens.space.inset}, ${safeArea.rtl.end})`,
    },
  },
});

/** The scrim: a click on it closes the dialog. */
export const backdrop = style({
  position: "absolute",
  inset: 0,
  backgroundColor: tokens.colour.scrim,
});

/**
 * The panel, which sits above the scrim. Its height follows the dynamic
 * viewport, so the on-screen keyboard leaves the list visible, and the list
 * scrolls.
 */
export const panel = style({
  position: "relative",
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) auto",
  gridTemplateRows: "auto auto auto minmax(0, 1fr) auto",
  gridTemplateAreas:
    '"title close" "field field" "message message" "list list" "footer footer"',
  alignContent: "start",
  columnGap: tokens.space.sm,
  rowGap: tokens.space.xs,
  boxSizing: "border-box",
  width: "100%",
  maxWidth: "28rem",
  maxHeight: "100%",
  minHeight: 0,
  padding: tokens.space.md,
  overflow: "hidden",
});

/** The heading, which names the dialog. */
export const title = style({
  gridArea: "title",
  alignSelf: "center",
  minWidth: 0,
  margin: 0,
  overflowWrap: "break-word",
  fontWeight: tokens.type.weight.semibold,
  fontSize: tokens.type.large.size,
  lineHeight: tokens.type.large.lineHeight,
  letterSpacing: tokens.type.large.tracking,
});

/**
 * The Close button, in the corner whatever its place in the tab order. It is
 * the compact 44 px target and stays that size as the text grows, so at 200%
 * the heading keeps the width it needs beside it.
 */
export const closeButton = style({
  gridArea: "close",
  width: fixedCompactTarget,
  height: fixedCompactTarget,
});

/** The text field, 17px (the `large` step) so iOS does not zoom on focus. */
export const field = style({
  gridArea: "field",
  boxSizing: "border-box",
  width: "100%",
  minHeight: tokens.size.control,
  margin: 0,
  paddingInline: tokens.space.md,
  border: `1px solid ${tokens.colour.controlBoundary}`,
  borderRadius: tokens.radius.control,
  backgroundColor: "transparent",
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  fontWeight: tokens.type.weight.regular,
  fontSize: tokens.type.large.size,
  lineHeight: tokens.type.large.lineHeight,
  letterSpacing: tokens.type.large.tracking,
  selectors: {
    "&:focus-visible": focusRingStyle,
    "&::placeholder": { color: tokens.colour.textMuted, opacity: 1 },
  },
});

/** A line of text under the field: that a command failed, or that nothing matched. */
export const message = style({
  gridArea: "message",
  margin: 0,
  paddingBlock: tokens.space.xs,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  selectors: {
    "&[hidden]": { display: "none" },
  },
});

/**
 * The screen height under which the shortcut footer gives its line to the
 * list. It is in `rem`, which a media query reads from the browser's own font
 * size, so it grows when a person raises that size: a 320 by 568 phone at the
 * default size is 35.5 rem high, and a desktop window is taller.
 */
const FOOTER_MIN_SCREEN_HEIGHT = "36rem";

/**
 * The line under the list that names the shortcut, in the quieter step. It
 * is left out on a screen too short for it (`FOOTER_MIN_SCREEN_HEIGHT`),
 * where a row of the list is worth more than a hint about a key.
 */
export const footer = style({
  gridArea: "footer",
  margin: 0,
  paddingBlockStart: tokens.space.xs,
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
  "@media": {
    [`(max-height: ${FOOTER_MIN_SCREEN_HEIGHT})`]: { display: "none" },
  },
});

/** The listbox, which scrolls. It is hidden while it has no rows. */
export const listbox = style({
  gridArea: "list",
  minHeight: 0,
  margin: 0,
  padding: 0,
  overflowY: "auto",
  overscrollBehavior: "contain",
  selectors: {
    "&:empty": { display: "none" },
  },
});

/**
 * The cue that the list has more rows below: in the list's own grid cell, over
 * its foot, centred. It lets every pointer event through, so a tap on it
 * reaches the row under it.
 */
export const listMoreCue = style([
  moreCue,
  {
    gridArea: "list",
    alignSelf: "end",
    margin: 0,
    marginBlockEnd: tokens.space.xxs,
  },
]);

/** A group of rows. */
export const group = style({
  display: "flex",
  flexDirection: "column",
  selectors: {
    "& + &": { borderBlockStart: `1px solid ${tokens.colour.hairline}` },
  },
});

/** A group's heading. */
export const groupTitle = style({
  paddingBlock: tokens.space.xs,
  paddingInline: tokens.space.md,
  color: tokens.colour.textMuted,
  fontWeight: tokens.type.weight.semibold,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/**
 * One row. The active row has a tint and a start bar (a border, so forced
 * colours still draws it), so it never relies on colour alone. A row that
 * cannot run is dimmed and says why.
 */
export const option = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: tokens.space.sm,
  boxSizing: "border-box",
  minHeight: tokens.size.control,
  paddingBlock: tokens.space.xs,
  paddingInline: tokens.space.md,
  borderInlineStart: `${tokens.space.xxs} solid transparent`,
  color: tokens.colour.text,
  cursor: "pointer",
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  selectors: {
    '&[aria-selected="true"]': {
      backgroundColor: tokens.colour.selectedRow,
      borderInlineStartColor: tokens.colour.accent,
    },
    '&[aria-disabled="true"]': { color: tokens.colour.textMuted },
  },
  "@media": {
    "(hover: hover)": {
      selectors: {
        '&:hover:not([aria-selected="true"])': {
          backgroundColor: tokens.colour.hairline,
        },
      },
    },
  },
});

/** A row's title and, under it, the reason it cannot run. */
export const optionText = style({
  display: "flex",
  flexDirection: "column",
  flex: "1 1 auto",
  minWidth: 0,
  overflowWrap: "anywhere",
});

/** The reason a row cannot run, in the quieter step. */
export const reason = style({
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/** A row's state, such as On or Current. */
export const detail = style({
  flexShrink: 0,
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});
