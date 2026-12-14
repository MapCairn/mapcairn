// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  focusRingStyle,
  surfaceBlurStyle,
  tokens,
  zLayer,
} from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";
import { chromeVar, chromeVars } from "../MapChrome/chromeVars";
import {
  MORE_CUE_ROOM,
  moreCue as moreCueBase,
  RING_ALLOWANCE,
} from "../moreCue.css";
import { panelWidth } from "../panelWidth";
import { safeArea } from "../safeArea";

/** Hidden after the exit transition, so a closed surface is not painted or hit. */
const closedVisibility = {
  visibility: "hidden",
  transition: [
    `transform ${tokens.motion.duration.base} ${tokens.motion.easing}`,
    `opacity ${tokens.motion.duration.base} ${tokens.motion.easing}`,
    `visibility 0s linear ${tokens.motion.duration.base}`,
  ].join(", "),
} as const;

/**
 * The sheet element's own box: it takes no room, so the surface is laid out
 * against the chrome slot as it was before the sheet was an element.
 */
export const elementHost = style({ display: "contents" });

/**
 * The sheet or side panel: one element styled by `data-layout`, so its
 * content stays mounted when a rotation or resize changes the layout.
 * Attribute selectors keep these rules above the shared surface look.
 *
 * Sheet layout: pinned to the bottom edge at the full detent's height
 * (`--sheet-full-height`) and moved down by `--sheet-offset`, both set with
 * CSSOM. Only the transform changes while dragging or settling, so a drag
 * never causes layout. `data-dragging` turns the transition off so the sheet
 * follows the finger; settling uses the spring.
 *
 * Panel layout: a floating panel on the left, starting below the top-start
 * slot (the search pill is docked there by the app, and the chrome
 * publishes that slot's bottom edge as `--chrome-top-start-bottom`) and
 * stopping at the bottom inset.
 *
 * Opening and closing animate transform and opacity only; the motion tokens
 * drop to near zero under `prefers-reduced-motion`.
 */
export const surface = style({
  ...surfaceBlurStyle,
  position: "absolute",
  zIndex: zLayer("sheet"),
  display: "flex",
  flexDirection: "column",
  boxSizing: "border-box",
  border: `1px solid ${tokens.colour.chromeBorder}`,
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  pointerEvents: "auto",
  selectors: {
    '&[data-layout="sheet"]': {
      insetInline: 0,
      insetBlockEnd: 0,
      height: `var(--sheet-full-height, calc(100% - ${tokens.space.inset}))`,
      borderStartStartRadius: tokens.radius.sheet,
      borderStartEndRadius: tokens.radius.sheet,
      boxShadow: tokens.shadow.sheet,
      paddingInlineStart: safeArea.ltr.start,
      paddingInlineEnd: safeArea.ltr.end,
      transform: "translateY(var(--sheet-offset, 100%))",
      transition: `transform ${tokens.motion.duration.slow} ${tokens.motion.spring}, opacity ${tokens.motion.duration.base} ${tokens.motion.easing}`,
    },
    '&[data-layout="sheet"][data-dragging="true"]': {
      transition: "none",
    },
    '&[data-layout="sheet"][data-state="closed"]': {
      ...closedVisibility,
      transform: "translateY(100%)",
      opacity: 0,
    },
    '&[data-layout="panel"]': {
      insetInlineStart: `calc(${tokens.space.inset} + ${safeArea.ltr.start})`,
      insetBlockStart: `calc(${chromeVar(chromeVars.topStartBottom, tokens.space.inset)} + ${tokens.space.sm})`,
      insetBlockEnd: `calc(${tokens.space.inset} + ${safeArea.bottom})`,
      width: `min(${panelWidth}, calc(100% - 2 * ${tokens.space.inset}))`,
      borderRadius: tokens.radius.sheet,
      boxShadow: tokens.shadow.floating,
      transform: "translateX(0)",
      opacity: 1,
      transition: `transform ${tokens.motion.duration.base} ${tokens.motion.easing}, opacity ${tokens.motion.duration.base} ${tokens.motion.easing}`,
    },
    '&[data-layout="panel"][data-state="closed"]': {
      ...closedVisibility,
      transform: `translateX(calc(-1 * ${tokens.space.lg}))`,
      opacity: 0,
    },
    '[dir="rtl"] &[data-layout="sheet"]': {
      paddingInlineStart: safeArea.rtl.start,
      paddingInlineEnd: safeArea.rtl.end,
    },
    '[dir="rtl"] &[data-layout="panel"]': {
      insetInlineStart: `calc(${tokens.space.inset} + ${safeArea.rtl.start})`,
    },
    '[dir="rtl"] &[data-layout="panel"][data-state="closed"]': {
      transform: `translateX(${tokens.space.lg})`,
    },
  },
});

/**
 * The header: handle, title and Close. In the sheet layout it is a drag
 * target with the handle, so it takes over touch gestures; the content below
 * keeps native scrolling.
 */
export const header = style({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) auto",
  gridTemplateAreas: '"handle handle" "brand close" "title close"',
  alignItems: "center",
  columnGap: tokens.space.xs,
  paddingInline: `${tokens.space.md} ${tokens.space.xs}`,
  paddingBlock: tokens.space.xs,
  flexShrink: 0,
  selectors: {
    '[data-layout="sheet"] > &': {
      touchAction: "none",
      userSelect: "none",
      WebkitUserSelect: "none",
    },
  },
});

/**
 * The resize handle: a real button the width of the header with a visible
 * grabber bar, tall enough to be a 44 px target.
 */
export const handle = style({
  gridArea: "handle",
  display: "grid",
  placeItems: "center",
  justifySelf: "center",
  width: `calc(${tokens.size.control} * 2)`,
  height: tokens.size.minTarget,
  margin: 0,
  marginBlockStart: `calc(-1 * ${tokens.space.xs})`,
  padding: 0,
  border: "none",
  borderRadius: tokens.radius.inner,
  backgroundColor: "transparent",
  color: tokens.colour.controlBoundary,
  cursor: "grab",
  touchAction: "none",
  selectors: {
    "&:focus-visible": focusRingStyle,
    '[data-dragging="true"] &': { cursor: "grabbing" },
  },
});

/** The grabber bar drawn inside the handle. */
export const grabber = style({
  width: tokens.space.xl,
  height: tokens.space.xxs,
  borderRadius: tokens.radius.inner,
  backgroundColor: "currentColor",
});

/**
 * The host's decorative brand, a small row above the side panel's title. It
 * takes no room without a brand (an empty grid row has no height).
 */
export const brand = style({
  gridArea: "brand",
  display: "flex",
  alignItems: "center",
  gap: tokens.space.xs,
  paddingBlockEnd: tokens.space.xs,
});

/** The title. Focus lands here when the surface opens. */
export const title = style({
  gridArea: "title",
  margin: 0,
  fontSize: tokens.type.large.size,
  lineHeight: tokens.type.large.lineHeight,
  letterSpacing: tokens.type.large.tracking,
  fontWeight: tokens.type.weight.semibold,
  overflowWrap: "anywhere",
  borderRadius: tokens.radius.inner,
  selectors: {
    "&:focus-visible": focusRingStyle,
  },
});

/**
 * Keeps Close in its grid cell. It spans the brand row and the title row, so
 * the 48 px button shares their height and the brand row adds no height of its
 * own beside the title; without a brand the first row is empty and Close sits
 * level with the title as before.
 */
export const close = style({ gridArea: "close" });

/** Where the content stops showing in the sheet layout: the visible foot, above the cue's own row, which the offset, the home indicator and the cue's room lift. */
const SHEET_CUE_TOP = `calc(100% - var(--sheet-offset, 0px) - ${safeArea.bottom} - ${MORE_CUE_ROOM})`;

/**
 * How far from the content's foot the end fade has ended and the content is
 * fully opaque: the home indicator, the cue's room, one spacing step of fade
 * and a focus ring. A control brought into view by Tab stops this clear, so it
 * and its ring are never drawn half-faded.
 */
const SHEET_FADE_END = `calc(${safeArea.bottom} + ${MORE_CUE_ROOM} + ${tokens.space.md} + ${RING_ALLOWANCE})`;

/**
 * The mask that fades the content's end out before the cue, in the sheet layout
 * (where the content's own foot is off screen at the lower detents, and the
 * cue lies over the foot of what shows): the content is gone by the cue's top,
 * so the cue covers no row text, over one spacing step.
 */
function sheetFade(above: boolean): string {
  const edge = tokens.space.md;
  const start = above ? `transparent, black ${edge}` : "black, black";
  return `linear-gradient(to bottom, ${start}, black calc(${SHEET_CUE_TOP} - ${edge}), transparent ${SHEET_CUE_TOP})`;
}

/**
 * The scrolling content. Overscroll stays inside so the page and the map do
 * not move, and the bottom padding clears the home indicator.
 *
 * In the sheet layout the sheet is always full height, moved down by
 * `--sheet-offset`, so at peek and half its lower part is off screen. The
 * bottom padding grows by that offset, so every section can still scroll up
 * into the visible part (for example the pin card a long-press opens).
 *
 * The element also carries `scrollFade`, which fades out the edge that has more behind it, so content
 * scrolled under the title row has no hard edge there.
 */
export const content = style({
  flex: "1 1 auto",
  minHeight: 0,
  overflowY: "auto",
  overscrollBehavior: "contain",
  paddingInline: tokens.space.md,
  paddingBlockEnd: `calc(${tokens.space.md} + ${safeArea.bottom})`,
  selectors: {
    // At the full detent the browser scrolls a focused control into view, and
    // it stops above the cue, which only the sheet layout draws.
    [`${surface}[data-layout="sheet"] &[data-scroll-more="below"], ${surface}[data-layout="sheet"] &[data-scroll-more="both"]`]:
      { scrollPaddingBlockEnd: SHEET_FADE_END },
    [`${surface}[data-layout="sheet"] &`]: {
      paddingBlockEnd: `calc(${tokens.space.md} + ${safeArea.bottom} + var(--sheet-offset, 0px))`,
    },
    // The end that has more is faded out before the cue, not at the content's
    // own foot, which is off screen at half. `scrollFade` fades the start.
    [`${surface}[data-layout="sheet"] &[data-scroll-more="below"]`]: {
      WebkitMaskImage: sheetFade(false),
      maskImage: sheetFade(false),
    },
    [`${surface}[data-layout="sheet"] &[data-scroll-more="both"]`]: {
      WebkitMaskImage: sheetFade(true),
      maskImage: sheetFade(true),
    },
  },
  "@media": {
    // High contrast wants every edge at full strength, as `scrollFade` does.
    "(forced-colors: active)": {
      selectors: {
        [`${surface}[data-layout="sheet"] &[data-scroll-more]`]: {
          WebkitMaskImage: "none",
          maskImage: "none",
        },
      },
    },
  },
});

/**
 * The cue that the content has more below. The content's own foot is off screen
 * at peek and half, so the cue sits at the foot of what shows: up from the
 * surface's bottom edge by the offset, the home indicator and a gap. It comes
 * right after the content, and is positioned over it rather than laid out with it, and it
 * shows while the content says `data-scroll-more` is `below` or `both`. It is for the sheet layout at half
 * and full, not at peek, where no content shows, and not for the panel, whose
 * content ends at its own edge.
 */
export const moreCue = style([
  moreCueBase,
  {
    position: "absolute",
    insetInline: 0,
    insetBlockEnd: `calc(var(--sheet-offset, 0px) + ${safeArea.bottom} + ${tokens.space.xxs})`,
    margin: 0,
    marginInline: "auto",
    selectors: {
      [`${surface}[data-detent="peek"] &, ${surface}[data-layout="panel"] &`]: {
        display: "none",
      },
    },
  },
]);

/**
 * A focus sentinel at either end of the modal sheet: an empty, zero-size box
 * that takes no room in the column and draws nothing.
 */
export const sentinel = style({
  display: "block",
  flex: "none",
  width: 0,
  height: 0,
  overflow: "hidden",
});
