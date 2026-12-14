// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";
import { chromeVar, chromeVars } from "../chrome/MapChrome/chromeVars";
import { scrollFade } from "../chrome/scrollFade.css";
import { fixedCompactTarget } from "../ui/fixedTarget";

const small = {
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
} as const;

/**
 * The panel: a floating surface that is as wide as its widest row, up to ten
 * of the extra-large spaces, and as tall as the chrome says there is room for:
 * the base room it measures, plus the toolbar raise and the sheet lift (both
 * zero or negative), which move the key's bottom edge in the same frame.
 * The header stays put and the blocks scroll under it.
 */
export const panel = style({
  display: "flex",
  flexDirection: "column",
  maxWidth: `calc(${tokens.space.xl} * 10)`,
  maxHeight: `calc(${chromeVar(chromeVars.mapKeyRoom, "100vh")} + ${chromeVar(chromeVars.mapKeyRaise, "0px")} + ${chromeVar(chromeVars.bottomLift, "0px")})`,
  fontFamily: tokens.type.family,
});

/** The heading and the toggle, on one row. */
export const header = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: tokens.space.sm,
  paddingInlineStart: tokens.space.md,
  selectors: {
    '[data-minimised="true"] > &': { paddingInlineStart: 0 },
  },
});

/** The visible heading of the open key. */
export const heading = style({
  margin: 0,
  fontWeight: tokens.type.weight.semibold,
  ...small,
});

/**
 * The one button that minimises and restores the key. Open, it is a square
 * icon; minimised, it grows into the chip with the strip of glyphs and the
 * count. Either way it is at least the compact target size, which stops
 * growing with the text at 44 px so the key stays on the map at large text.
 */
export const toggle = style({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: tokens.space.sm,
  boxSizing: "border-box",
  minWidth: fixedCompactTarget,
  minHeight: fixedCompactTarget,
  margin: 0,
  padding: 0,
  border: "none",
  borderRadius: tokens.radius.pill,
  backgroundColor: "transparent",
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  fontWeight: tokens.type.weight.semibold,
  cursor: "pointer",
  ...small,
  selectors: {
    '&[aria-expanded="false"]': { paddingInline: tokens.space.md },
    "&:focus-visible": focusRingStyle,
  },
  "@media": {
    "(hover: hover)": {
      selectors: { "&:hover": { backgroundColor: tokens.colour.hairline } },
    },
  },
});

/**
 * The first glyph of each layer's key, side by side. Each glyph's picture has
 * room around the marker, so the gap is small.
 */
export const strip = style({
  display: "inline-flex",
  alignItems: "center",
  gap: tokens.space.xxs,
});

/** "Key, 3 layers", on one line so the chip stays as narrow as it can be. */
export const chipText = style({
  fontVariantNumeric: "tabular-nums",
  whiteSpace: "nowrap",
});

/**
 * The box around what scrolls. It carries the focus ring of the scroller, which
 * is drawn inside its edge (the panel's shape would cut a ring drawn outside
 * it, and the box is as tall as the room the chrome gives the key, so there is
 * none beyond it), and not on the scroller itself: the scroller's end fades
 * with a mask, and a mask would take the ring's edge there away.
 */
export const bodyFrame = style({
  display: "flex",
  flexDirection: "column",
  minHeight: 0,
  selectors: {
    "&:has(> :focus-visible)": {
      ...focusRingStyle,
      outlineOffset: `calc(-1 * ${tokens.focus.outerWidth})`,
      boxShadow: `inset 0 0 0 calc(${tokens.focus.outerWidth} + ${tokens.focus.innerWidth}) ${tokens.colour.focusRingInner}`,
    },
  },
});

/**
 * What scrolls inside the panel. It has a tab stop only while its content is
 * taller than it is, so the keyboard can scroll it; its ring is its frame's.
 * The end that has more behind it fades (`scrollFade`, from `data-scroll-more`).
 */
export const body = style([
  scrollFade,
  {
    minHeight: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    padding: `0 ${tokens.space.md} ${tokens.space.md}`,
    selectors: {
      "&:focus-visible": { outlineWidth: 0 },
    },
  },
]);

/** The blocks, one under another. */
export const blocks = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.md,
});

/** One layer: its name, the time it shows if it has one, and its rows. */
export const block = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
});

/** A layer's name. */
export const layerName = style({
  margin: 0,
  fontWeight: tokens.type.weight.semibold,
  ...small,
});

/** The day or time a layer shows, in words. */
export const when = style({
  margin: 0,
  color: tokens.colour.textMuted,
  ...small,
  fontVariantNumeric: "tabular-nums",
});

/** The private element's own box: none, so its panel is the slot's child. */
export const elementHost = style({ display: "contents" });
