// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens, zLayer } from "@mapcairn/theme";
import { globalStyle, style } from "@vanilla-extract/css";
import { CHROME_HEIGHT_CSS } from "../../chrome/bottomRowCap";
import {
  CHROME_CONTAINER,
  PILL_COMMANDS_MIN_WIDTH,
} from "../../chrome/commandsRoom";
import { chromeVar, chromeVars } from "../../chrome/MapChrome/chromeVars";
import { fixedCompactTarget } from "../../ui/fixedTarget";

/**
 * The wrapper: the pill and, below it, the results panel. The slot that holds
 * the wrapper owns its position. It is the panel's containing block where the
 * panel hangs from it (see `panel`).
 */
export const root = style({
  position: "relative",
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
  width: "100%",
  minWidth: 0,
});

/** The 48px pill row: input, clear button, Search button. */
export const pill = style({
  display: "flex",
  alignItems: "center",
  gap: tokens.space.xs,
  boxSizing: "border-box",
  height: tokens.size.control,
  paddingInlineStart: tokens.space.md,
  paddingInlineEnd: tokens.space.xxs,
  selectors: {
    "&:has(> input:focus-visible)": focusRingStyle,
  },
});

/**
 * The buttons keep their size. The input's own width comes from its `size`,
 * which a wide font makes larger than the pill, and without this the buttons
 * give way to it and fall under the 44px target.
 */
globalStyle(`${pill} > button`, { flexShrink: 0 });

/**
 * The pill's buttons stop growing with the text at the 44 px compact size, so
 * at 200% on a 320 px screen the input keeps room for its whole placeholder.
 * The pill itself stays as tall as the text needs.
 */
globalStyle(`${pill} > button`, {
  width: fixedCompactTarget,
  height: fixedCompactTarget,
});

/**
 * The Commands button of a pill whose bar draws one too. It is left out where
 * the chrome is too narrow for the pill to keep its whole placeholder beside it
 * (see `commandsRoom`), and the bar draws it there.
 */
export const commandsLeftOutWhenNarrow = style({
  "@container": {
    [`${CHROME_CONTAINER} (width < ${PILL_COMMANDS_MIN_WIDTH})`]: {
      display: "none",
    },
  },
});

/**
 * The input, 17px (the `large` step) so iOS does not zoom on focus. The
 * focus ring is drawn on the pill with `:has(input:focus-visible)`, so the input itself
 * has no outline of its own.
 */
export const input = style({
  flex: "1 1 auto",
  minWidth: 0,
  height: "100%",
  margin: 0,
  padding: 0,
  border: "none",
  borderRadius: tokens.radius.inner,
  backgroundColor: "transparent",
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  fontWeight: tokens.type.weight.regular,
  fontSize: tokens.type.large.size,
  lineHeight: tokens.type.large.lineHeight,
  letterSpacing: tokens.type.large.tracking,
  textOverflow: "ellipsis",
  selectors: {
    // The pill draws the focus ring (:has(> input:focus-visible)); a transparent
    // outline hides the browser default but stays visible in forced-colours mode.
    "&:focus": { outline: "2px solid transparent" },
    "&::placeholder": { color: tokens.colour.textMuted, opacity: 1 },
  },
});

/** The most of the map's box the results list may take, as a fraction of its height. */
const RESULTS_MAX_BOX_SHARE = 0.5;

/**
 * The results panel, on the raised chrome layer so it sits over the other
 * chrome. In the sheet layout it hangs from the pill and takes no room, and
 * leaves the end stack's column free, so the controls under the pill keep their
 * places while results open (the end stack would otherwise be pushed down
 * below the list). In the panel layout the pill and the list are in the first
 * column, away from the end stack, and the list is laid out in flow.
 */
export const panel = style({
  position: "relative",
  zIndex: zLayer("chromeRaised"),
  display: "flex",
  flexDirection: "column",
  maxHeight: `calc(${CHROME_HEIGHT_CSS} * ${RESULTS_MAX_BOX_SHARE})`,
  overflowY: "auto",
  overscrollBehavior: "contain",
  selectors: {
    "&[hidden]": { display: "none" },
    '[data-layout="sheet"] &': {
      position: "absolute",
      insetInlineStart: 0,
      insetBlockStart: `calc(100% + ${tokens.space.xs})`,
      width: `calc(100% - ${chromeVar(chromeVars.endStackWidth, "0px")} - ${tokens.space.sm})`,
    },
  },
});

/** The listbox. It is hidden while it has no options. */
export const listbox = style({
  margin: 0,
  padding: 0,
  listStyle: "none",
  selectors: {
    "&:empty": { display: "none" },
  },
});

/**
 * One option. The active option has a tint, a start bar (a border, so forced
 * colours still draws it) and a chevron, so it never relies on colour alone.
 */
export const option = style({
  display: "flex",
  alignItems: "center",
  gap: tokens.space.sm,
  boxSizing: "border-box",
  minHeight: tokens.size.control,
  paddingBlock: tokens.space.xs,
  paddingInline: tokens.space.md,
  borderInlineStart: `${tokens.space.xxs} solid transparent`,
  color: tokens.colour.text,
  cursor: "pointer",
  selectors: {
    "& + &": { borderBlockStart: `1px solid ${tokens.colour.hairline}` },
    '&[aria-selected="true"]': {
      backgroundColor: tokens.colour.selectedRow,
      borderInlineStartColor: tokens.colour.accent,
    },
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

/** Label and secondary label, stacked. */
export const optionText = style({
  display: "flex",
  flexDirection: "column",
  flex: "1 1 auto",
  minWidth: 0,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
});

/** The place name. */
export const optionLabel = style({ fontWeight: tokens.type.weight.semibold });

/** The quieter second line. */
export const optionSecondary = style({
  color: tokens.colour.textMuted,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/** The chevron that marks the active option. It takes no space when absent. */
export const chevron = style({
  flexShrink: 0,
  color: tokens.colour.accent,
});

/** A line of text in the panel (searching, nothing found, unavailable). */
export const message = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: tokens.space.sm,
  boxSizing: "border-box",
  minHeight: tokens.size.control,
  paddingBlock: tokens.space.xs,
  paddingInline: tokens.space.md,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  color: tokens.colour.text,
});

/* The words give way, so a button beside them keeps its own on one line. */
globalStyle(`${message} > button`, { flexShrink: 0 });

globalStyle(`${listbox} + ${message}`, {
  borderBlockStart: `1px solid ${tokens.colour.hairline}`,
});

/**
 * The private element that draws the pill adds no box of its own, so the
 * wrapper is laid out as a child of the chrome's top-start slot, as it was
 * before.
 */
export const elementHost = style({ display: "contents" });
