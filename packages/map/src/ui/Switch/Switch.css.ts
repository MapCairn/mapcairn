// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** Space reserved between the track edge and the thumb. */
const trackInset = `calc(${tokens.space.xxs} / 2)`;
/** Track width: room for two thumbs side by side plus the gap between them. */
const trackWidth = `calc(${tokens.size.icon} * 2 + ${tokens.space.xs})`;
/** Track height: one thumb plus the inset and border on both sides. */
const trackHeight = `calc(${tokens.size.icon} + ${tokens.space.xs})`;

/** The whole row: text on the start side, the control on the end side. */
export const row = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: tokens.space.md,
  minHeight: tokens.size.control,
});

/** Label and description column. The label fills it so the whole text toggles. */
export const text = style({
  display: "flex",
  flexDirection: "column",
  flex: 1,
  minWidth: 0,
});

/** The visible label, a real `label` element. */
export const label = style({
  display: "flex",
  alignItems: "center",
  minHeight: tokens.size.control,
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  fontWeight: tokens.type.weight.regular,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  cursor: "pointer",
  selectors: {
    [`${row}[data-disabled="true"] &`]: { cursor: "not-allowed" },
  },
});

/** Optional supporting text below the label. */
export const description = style({
  marginBlockStart: `calc(${tokens.space.xxs} * -1)`,
  paddingBlockEnd: tokens.space.xs,
  color: tokens.colour.textMuted,
  fontFamily: tokens.type.family,
  fontWeight: tokens.type.weight.regular,
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
});

/**
 * The box that holds the input and the drawing of the switch: as wide as the
 * track and at least the minimum target tall, so the pointer target is 44px
 * high while the track keeps its size. It sits inside the row, which is taller
 * still, so the larger box never reaches a neighbour.
 */
export const control = style({
  boxSizing: "border-box",
  display: "grid",
  alignItems: "center",
  flexShrink: 0,
  width: trackWidth,
  minHeight: tokens.size.minTarget,
  selectors: {
    [`${row}[data-disabled="true"] &`]: { opacity: 0.5 },
  },
});

/**
 * The checkbox, with `role="switch"`. It draws nothing of its own: it fills
 * the control box, takes the pointer and the focus, and shows the focus ring.
 * The track and thumb, in the same grid cell, show its state.
 */
export const input = style({
  appearance: "none",
  gridArea: "1 / 1",
  boxSizing: "border-box",
  width: "100%",
  height: "100%",
  margin: 0,
  border: "none",
  borderRadius: tokens.radius.pill,
  backgroundColor: "transparent",
  cursor: "pointer",
  selectors: {
    "&:focus-visible": focusRingStyle,
    "&:disabled": { cursor: "not-allowed" },
  },
});

/**
 * The visible track. Its edge is `controlBoundary` so the control is
 * identifiable at 3:1 against the surface in both states; on shows an accent
 * fill as well. `forced-color-adjust: none` keeps the mapped system colours,
 * otherwise the thumb would vanish into the track.
 */
export const track = style({
  gridArea: "1 / 1",
  boxSizing: "border-box",
  display: "flex",
  alignItems: "center",
  width: trackWidth,
  height: trackHeight,
  padding: trackInset,
  border: `2px solid ${tokens.colour.controlBoundary}`,
  borderRadius: tokens.radius.pill,
  backgroundColor: tokens.colour.surfaceRaised,
  forcedColorAdjust: "none",
  pointerEvents: "none",
  selectors: {
    [`${input}[data-state="checked"] + &`]: {
      backgroundColor: tokens.colour.accentFill,
      borderColor: tokens.colour.accentFill,
    },
  },
  "@media": {
    "(hover: hover)": {
      selectors: {
        [`${input}:hover:not(:disabled)[data-state="unchecked"] + &`]: {
          backgroundColor: tokens.colour.accentTint,
        },
      },
    },
  },
});

/** The sliding thumb, which carries the tick when on. */
export const thumb = style({
  boxSizing: "border-box",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  width: tokens.size.icon,
  height: tokens.size.icon,
  padding: tokens.space.xxs,
  borderRadius: tokens.radius.round,
  backgroundColor: tokens.colour.controlBoundary,
  color: tokens.colour.accent,
  forcedColorAdjust: "none",
  transitionProperty: "transform",
  transitionDuration: tokens.motion.duration.base,
  transitionTimingFunction: tokens.motion.easing,
  selectors: {
    [`${input}[data-state="checked"] + ${track} > &`]: {
      backgroundColor: tokens.colour.accentContrast,
      transform: `translateX(${tokens.size.icon})`,
    },
    [`[dir="rtl"] ${input}[data-state="checked"] + ${track} > &`]: {
      transform: `translateX(calc(-1 * ${tokens.size.icon}))`,
    },
  },
});

/** The tick inside the thumb: a non-colour, non-position cue for the on state. */
export const tick = style({
  width: "100%",
  height: "100%",
});
