// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  focusRingStyle,
  surfaceBlurStyle,
  tokens,
  zLayer,
} from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";
import { fixedCompactTarget } from "../../ui/fixedTarget";
import { chromeVar, chromeVars } from "../MapChrome/chromeVars";
import { cueClearanceSelectors } from "../moreCue.css";

/**
 * The anchor for the popover. The button sits at the end edge of the
 * bottom-end slot; the popover is positioned against this box.
 */
export const root = style({
  position: "relative",
  display: "flex",
  justifyContent: "flex-end",
});

/**
 * The credits button sits on the same translucent chrome surface as the other
 * controls, so the icon reads over any basemap, over place names on a raster
 * map included. Hover keeps the surface and adds the hairline tint over it.
 *
 * It overrides the `IconButton` recipe, which sits in a lower cascade layer
 * (DESIGN.md, "Overriding a primitive"), so the surface, radius and shadow win
 * whatever order the stylesheets load in. The focus ring (whose inner ring is a
 * shadow) and the hover tint are set here too, to stay above the floating
 * shadow and the surface.
 */
export const onMapIcon = style({
  ...surfaceBlurStyle,
  borderRadius: tokens.radius.round,
  boxShadow: tokens.shadow.floating,
  selectors: {
    "&:focus-visible": focusRingStyle,
    '&:hover:not([aria-disabled="true"])': {
      backgroundColor: tokens.colour.surface,
      backgroundImage: `linear-gradient(${tokens.colour.hairline}, ${tokens.colour.hairline})`,
    },
  },
});

/** The end stack's width plus the gap after it: how far a beside popover moves inwards. */
const besideOffset = `calc(${chromeVar(chromeVars.endStackWidth, "0px")} + ${tokens.space.sm})`;

/** The step the popover sits above the top of the bottom row. */
const popoverStep = tokens.space.xs;

/**
 * A room the chrome measured from the top of the bottom row, less the step
 * the popover sits above that row, so its top still stops a gap below the
 * slot above it, and less the extra rise over a toolbar it shares width with.
 */
function roomAboveStep(
  room:
    | typeof chromeVars.bottomEndRoom
    | typeof chromeVars.bottomEndBesideRoom
    | typeof chromeVars.bottomEndBesideBarRoom,
): string {
  return `calc(${chromeVar(room, "100vh")} - ${popoverStep} - ${chromeVar(chromeVars.popoverCentreRise, "0px")})`;
}

/**
 * The same room for a popover that sits beside the readout, not over it. The
 * room is measured from the top of the whole bottom row, which a toolbar that
 * lifts the scale bar and the readout puts well above the credits button, but
 * this popover rises only from the button, so it has the height of that lift
 * as well.
 */
function roomAboveButtonStep(
  room:
    | typeof chromeVars.bottomEndRoom
    | typeof chromeVars.bottomEndBesideRoom
    | typeof chromeVars.bottomEndBesideBarRoom,
): string {
  return `calc(${roomAboveStep(room)} + ${chromeVar(chromeVars.bottomEndRise, "0px")})`;
}

/**
 * The credits popover. It grows upwards and inwards from the button, on the
 * `chromeRaised` layer. Its width is capped at the chrome width minus both
 * insets, and its height at the room the chrome measures between the end
 * stack and the bottom row, less the step it sits above that row, so it stops
 * a gap below the end stack above it. It
 * sits a gap above the top of the whole bottom row, not just the button
 * (`bottomEndRise` is how far a taller neighbour, such as the readout with
 * the cursor coordinates, reaches above the button), so it never covers the
 * scale bar or the coordinates beside the button; the rise is a transform, so
 * it slides when the readout's height changes (from `data-settled="true"`, with
 * the base duration, which the tokens drop to near zero under
 * `prefers-reduced-motion`). With `data-readout-clear="true"` (set when the popover starts a gap after the
 * readout's end edge, so the two share no width) it sits only a step above
 * the button, next to it, and the rise is left out.
 *
 * With `data-placement="beside"` (chosen when the list would scroll above the
 * button) its end edge moves a gap clear of the end stack's start edge, and
 * it may rise to the gap below the search row. Its width then also leaves the
 * side panel's room. Anything that still does not fit scrolls inside it, and
 * `data-scroll-more` says so to the cue (`moreCueSticky`) at its foot.
 */
export const popover = style({
  ...surfaceBlurStyle,
  position: "absolute",
  insetBlockEnd: `calc(100% + ${popoverStep})`,
  transform: `translateY(calc(-1 * ${chromeVar(chromeVars.bottomEndRise, "0px")}))`,
  // The extra rise over a toolbar or message in the bottom-centre slot it shares
  // width with. It is `translate`, which no transition covers, and the chrome
  // writes it in the observer callback that sees the slot change, so the popover
  // is clear of the slot in that frame and never slides over it, unlike the
  // readout's rise above, which is a `transform` that slides.
  translate: `0 calc(-1 * ${chromeVar(chromeVars.popoverCentreRise, "0px")})`,
  insetInlineEnd: 0,
  zIndex: zLayer("chromeRaised"),
  boxSizing: "border-box",
  width: "max-content",
  maxWidth: `calc(${chromeVar(chromeVars.width, "100vw")} - 2 * ${tokens.space.inset})`,
  maxHeight: roomAboveStep(chromeVars.bottomEndRoom),
  overflowY: "auto",
  // A credit is one long word at large text on a narrow screen, so it breaks
  // inside the word before it would be cut at the popover's edge.
  overflowWrap: "anywhere",
  overscrollBehavior: "contain",
  margin: 0,
  // No block padding: the more cue sticks to the content edge, which padding
  // would lift above the popover's own edge. The list carries it.
  paddingBlock: 0,
  paddingInline: tokens.space.md,
  border: `1px solid ${tokens.colour.chromeBorder}`,
  borderRadius: tokens.radius.control,
  boxShadow: tokens.shadow.floating,
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
  fontWeight: tokens.type.weight.regular,
  selectors: {
    ...cueClearanceSelectors,
    "&[hidden]": { display: "none" },
    "&:focus-visible": focusRingStyle,
    '&[data-readout-clear="true"]': {
      transform: "none",
      maxHeight: roomAboveButtonStep(chromeVars.bottomEndRoom),
    },
    // The rise follows the readout's height, which changes as the cursor
    // coordinates appear and go, so it slides rather than jumps. Only once the
    // popover has been on screen for a frame, so opening never slides it.
    '&[data-settled="true"]': {
      transition: `transform ${tokens.motion.duration.base} ${tokens.motion.easing}`,
    },
    // The fade after the credits' first showing, after the rule above so that
    // it wins. The duration token drops to near zero under
    // prefers-reduced-motion, and the component skips the fade altogether when
    // reduced motion is on.
    '&[data-closing="true"]': {
      opacity: 0,
      transition: `opacity ${tokens.motion.duration.base} ${tokens.motion.easing}`,
    },
    '&[data-placement="beside"]': {
      insetInlineEnd: besideOffset,
      maxWidth: `calc(${chromeVar(chromeVars.width, "100vw")} - 2 * ${tokens.space.inset} - ${besideOffset} - ${chromeVar(chromeVars.bottomStartX, "0px")})`,
      maxHeight: roomAboveStep(chromeVars.bottomEndBesideRoom),
    },
    '&[data-placement="beside"][data-readout-clear="true"]': {
      maxHeight: roomAboveButtonStep(chromeVars.bottomEndBesideRoom),
    },
    // A popover beside the end stack that reaches over the bar under the
    // search pill stops below that bar. Where it clears the bar this does not
    // apply, and it keeps the room up to the search pill.
    '&[data-placement="beside"]:not([data-bar-clear="true"])': {
      maxHeight: roomAboveStep(chromeVars.bottomEndBesideBarRoom),
    },
    '&[data-placement="beside"][data-readout-clear="true"]:not([data-bar-clear="true"])':
      {
        maxHeight: roomAboveButtonStep(chromeVars.bottomEndBesideBarRoom),
      },
  },
});

/** The credit lines, one per row. */
export const list = style({
  display: "flex",
  flexDirection: "column",
  margin: 0,
  paddingBlock: tokens.space.sm,
  paddingInline: 0,
  listStyle: "none",
});

/**
 * The host's About link, set apart from the credits by a hairline so it does
 * not read as one of them.
 */
export const about = style({
  borderBlockStart: `1px solid ${tokens.colour.hairline}`,
});

/**
 * A credit link: underlined so it is not identified by colour alone, and at
 * least the compact target tall, with its text centred, so it is easy to hit
 * inside the popover.
 */
export const link = style({
  display: "inline-flex",
  alignItems: "center",
  minBlockSize: fixedCompactTarget,
  color: tokens.colour.accent,
  textDecorationLine: "underline",
  borderRadius: tokens.radius.inner,
  selectors: {
    "&:focus-visible": focusRingStyle,
  },
});

// Last in the file: a style added earlier renumbers the class names after it,
// which the server skeleton shares.
/** The private element's own box: none, so its content is the slot's child. */
export const elementHost = style({ display: "contents" });
