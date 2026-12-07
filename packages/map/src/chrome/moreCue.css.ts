// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** The side of the cue, in px. */
const CUE_SIZE = tokens.space.lg;

/** One stroke of the cue's chevron: a line two pixels thick along a box's diagonal. */
function stroke(corner: "left" | "right"): string {
  const colour = tokens.color.text;
  return `linear-gradient(to bottom ${corner}, transparent calc(50% - 1px), ${colour} calc(50% - 1px), ${colour} calc(50% + 1px), transparent calc(50% + 1px))`;
}

/**
 * A small round badge with a chevron that points down, for the end of a
 * scroller that has more below: a fade alone does not say that, when the cut
 * falls between two rows (see `scrollFade`). It is a decorative element placed
 * straight after the scroller in a column, and it takes no room: it is drawn
 * over the scroller's last edge, centred, and lets every pointer event
 * through. It shows only while the scroller before it says `data-scroll-more`
 * is `below` or `both`, so it is gone once the end is in view.
 */
export const moreCue = style({
  display: "none",
  flex: "none",
  alignSelf: "center",
  boxSizing: "border-box",
  inlineSize: CUE_SIZE,
  blockSize: CUE_SIZE,
  marginBlockStart: `calc(-1 * (${CUE_SIZE} + ${tokens.space.xxs}))`,
  marginBlockEnd: tokens.space.xxs,
  border: `1px solid ${tokens.color.controlBoundary}`,
  borderRadius: tokens.radius.pill,
  backgroundColor: tokens.color.surfaceRaised,
  backgroundImage: [stroke("left"), stroke("right")].join(", "),
  backgroundSize: "30% 30%",
  backgroundPosition: "28.57% 50%, 71.43% 50%",
  backgroundRepeat: "no-repeat",
  pointerEvents: "none",
  selectors: {
    '[data-scroll-more="below"] + &, [data-scroll-more="both"] + &': {
      display: "block",
    },
  },
});
