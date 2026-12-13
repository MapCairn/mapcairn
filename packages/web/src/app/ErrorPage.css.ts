// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import { createContainer, style } from "@vanilla-extract/css";

/** The error page as a container, so the cairn can answer to the room the page has. */
const PAGE_CONTAINER = createContainer();

/** Fills the fixed page and centres the message. */
export const page = style({
  display: "grid",
  placeItems: "center",
  height: "100%",
  padding: tokens.space.inset,
  overflowY: "auto",
  backgroundColor: tokens.colour.pageBackground,
  containerName: PAGE_CONTAINER,
  containerType: "size",
});

/** The cairn and the card, one above the other, centred together. */
export const stack = style({
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: tokens.space.lg,
});

/** How many control heights tall the not-found page's cairn stands at most. */
const CAIRN_HEIGHT_IN_CONTROLS = 3;

/**
 * The most of the screen's height the cairn may take, so on a short screen or
 * at a large text size it shrinks and the card, with its way back to the map,
 * stays in view.
 */
const CAIRN_MAX_SCREEN_SHARE = "12dvh";

/**
 * Below this page height the cairn is left out altogether: a phone on its
 * side at the usual text size, or a phone held upright at a large one. In a
 * container query `rem` follows the page's text size, so the threshold grows
 * with the text.
 */
const CAIRN_HIDDEN_BELOW_HEIGHT = "30rem";

/**
 * The not-found page's cairn: a brand moment, so it is large, in the accent,
 * as tall as three controls, but never more than a small share of the screen.
 */
export const cairn = style({
  display: "block",
  height: `min(calc(${tokens.size.control} * ${CAIRN_HEIGHT_IN_CONTROLS}), ${CAIRN_MAX_SCREEN_SHARE})`,
  width: "auto",
  color: tokens.colour.accent,
  "@container": {
    [`${PAGE_CONTAINER} (height < ${CAIRN_HIDDEN_BELOW_HEIGHT})`]: {
      display: "none",
    },
  },
});

/**
 * A stone of the not-found page's cairn. The page links only its own
 * stylesheet, not the header's brand one, so it paints the stones itself.
 */
export const cairnStone = style({
  fill: "currentColor",
  stroke: "currentColor",
});

/** The halo under each stone, in the page's ground, so a line shows between stones. */
export const cairnHalo = style({
  fill: tokens.colour.pageBackground,
  stroke: tokens.colour.pageBackground,
});

/** The message card: opaque, so it reads the same over any background. */
export const card = style({
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: tokens.space.md,
  maxWidth: "32rem",
  padding: tokens.space.lg,
  borderRadius: tokens.radius.sheet,
  backgroundColor: tokens.colour.surfaceRaised,
  boxShadow: tokens.shadow.sheet,
  color: tokens.colour.text,
});

/** The page's `h1`, in the title size, as the one heading on the error page. */
export const title = style({
  margin: 0,
  fontSize: tokens.type.title.size,
  lineHeight: tokens.type.title.lineHeight,
  letterSpacing: tokens.type.title.tracking,
  fontWeight: tokens.type.weight.semibold,
});

/** The explanation under the title, in muted text so the title leads. */
export const message = style({
  margin: 0,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  color: tokens.colour.textMuted,
});

/** A standalone link: a full-size target (WCAG 2.5.8), its text centred in it. */
export const link = style({
  display: "inline-flex",
  alignItems: "center",
  minHeight: tokens.size.minTarget,
  color: tokens.colour.accent,
  textUnderlineOffset: "0.2em",
});
