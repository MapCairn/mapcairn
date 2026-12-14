// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** The side of the cue: the `lg` spacing step, 24 px. */
const CUE_SIZE = tokens.space.lg;

/** How far the cue sits above the edge of the scroller it belongs to: the `xxs` step, 4 px. */
const CUE_INSET = tokens.space.xxs;

/** The sides of the chevron's square: the `xs` step, 8 px, so its point is a little under half the cue. */
const CHEVRON_ARM = tokens.space.xs;

/** The turn that makes two borders of a square a chevron that points down. */
const CHEVRON_TURN = "45deg";

/** The lift that puts the chevron's middle, not its square's, at the centre of the cue: a quarter of the square's side. */
const CHEVRON_LIFT = "-25%";

/** The chevron's stroke, the focus ring's own width, so both read at one weight. */
const CHEVRON_STROKE = tokens.focus.outerWidth;

/**
 * What a focus ring takes beyond its element: the outline, which sits one
 * inner-ring width away from it, and the inner ring itself.
 */
export const RING_ALLOWANCE = `calc(${tokens.focus.outerWidth} + 2 * ${tokens.focus.innerWidth})`;

/**
 * The most of the scrollport's height the clearance may take. A scroller one
 * row high (a short landscape bar) could not bring a control clear of both
 * edges otherwise.
 */
const CLEARANCE_SHARE_MAX = "20%";

/**
 * The room the cue takes at the foot of its scroller, plus a focus ring, so a
 * control brought into view by Tab stops clear of it, within
 * {@link CLEARANCE_SHARE_MAX}.
 */
const CUE_CLEARANCE = `min(calc(${CUE_SIZE} + 2 * ${CUE_INSET} + ${RING_ALLOWANCE}), ${CLEARANCE_SHARE_MAX})`;

/** The pull that lays a cue over the foot of the scroller before it instead of under it: the cue and the gap it keeps from the edge. */
export const MORE_CUE_OVERLAP = `calc(-1 * (${CUE_SIZE} + ${CUE_INSET}))`;

/** A scroller's own state in which its cue shows: there is more below. */
const MORE_BELOW = '&[data-scroll-more="below"], &[data-scroll-more="both"]';

/**
 * For a scroller that has a cue: while the cue shows, a control scrolled into
 * view stops above it. Spread it into the scroller's `selectors`.
 */
export const cueClearanceSelectors = {
  [MORE_BELOW]: { scrollPaddingBlockEnd: CUE_CLEARANCE },
} as const;

/**
 * A small round chevron that points down, for the end of a scroller that has
 * more below: a fade alone does not say that, when the cut falls between two
 * rows (see `scrollFade`). It is decoration, not a control: it has no border
 * or shadow, it is `aria-hidden`, and it lets every pointer event through to
 * what is under it. It is placed straight after the scroller in a column and
 * takes no room: it is drawn over the scroller's last edge, centred. It shows
 * only while the scroller before it says `data-scroll-more` is `below` or
 * `both`, so it is gone once the end is in view. The chevron is the borders of
 * a rotated square drawn in `currentColor`, which forced colours recolour to
 * their own text colour.
 */
export const moreCue = style({
  display: "none",
  flex: "none",
  // Positioned, so it paints over the scroller before it: a mask makes the
  // scroller a stacking context, which otherwise paints above its siblings.
  position: "relative",
  alignSelf: "center",
  placeItems: "center",
  boxSizing: "border-box",
  inlineSize: CUE_SIZE,
  blockSize: CUE_SIZE,
  marginBlockStart: MORE_CUE_OVERLAP,
  marginBlockEnd: CUE_INSET,
  borderRadius: tokens.radius.pill,
  backgroundColor: tokens.colour.surfaceRaised,
  color: tokens.colour.text,
  pointerEvents: "none",
  selectors: {
    '[data-scroll-more="below"] + &, [data-scroll-more="both"] + &': {
      display: "grid",
    },
    "&::after": {
      content: '""',
      inlineSize: CHEVRON_ARM,
      blockSize: CHEVRON_ARM,
      borderInlineEnd: `${CHEVRON_STROKE} solid currentColor`,
      borderBlockEnd: `${CHEVRON_STROKE} solid currentColor`,
      transform: `translateY(${CHEVRON_LIFT}) rotate(${CHEVRON_TURN})`,
    },
    // The inline end is the left in right-to-left text, so the square turns the other way.
    '[dir="rtl"] &::after': {
      transform: `translateY(${CHEVRON_LIFT}) rotate(-${CHEVRON_TURN})`,
    },
  },
});

/** The height of the row an in-flow cue takes while it shows: the cue and the gap on each side of it. */
export const MORE_CUE_ROOM = `calc(${CUE_SIZE} + 2 * ${CUE_INSET})`;

/**
 * The cue for a scroller that has the room: it takes its own row after the
 * scroller instead of lying over its last edge, so it covers no control. The
 * scroller gives up the cue's height, and the cue's row is there only while the
 * scroller says there is more below.
 */
export const moreCueInFlow = style([
  moreCue,
  {
    marginBlockStart: CUE_INSET,
    selectors: {
      // At the end its row stays, with the chevron gone, so the scroller keeps
      // its height: one that gave the row back would grow under the finger and
      // lose the end it had reached.
      '[data-scroll-more="above"] + &': {
        display: "grid",
        visibility: "hidden",
      },
    },
  },
]);

/**
 * The cue for a scroller that holds it as its last child, for a scroller whose
 * parent has no room for a sibling: it sticks to the scroller's visible edge
 * instead, centred (its auto margins centre it in a block as well as in a
 * column), and its negative margin takes back the room it would add.
 */
export const moreCueSticky = style([
  moreCue,
  {
    position: "sticky",
    insetBlockEnd: CUE_INSET,
    marginInline: "auto",
    selectors: {
      '[data-scroll-more="below"] > &, [data-scroll-more="both"] > &': {
        display: "grid",
      },
    },
  },
]);

/**
 * The sticky cue for a flex column with a gap, as the end stack is: the
 * negative margin also takes back the gap the cue's own row would add.
 */
export const moreCueInside = style([
  moreCueSticky,
  {
    marginBlockStart: `calc(-1 * (${CUE_SIZE} + ${CUE_INSET} + ${tokens.space.sm}))`,
  },
]);
