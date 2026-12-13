// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** The whole control: header line with label and value, then the slider. */
export const root = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xxs,
});

/** Label on the start side, value readout on the end side. */
export const header = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "baseline",
  justifyContent: "space-between",
  gap: tokens.space.md,
});

/** The visible label, a real `label` element. */
export const label = style({
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  fontWeight: tokens.type.weight.regular,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  minWidth: 0,
  overflowWrap: "anywhere",
});

/** The visible value readout. */
export const value = style({
  color: tokens.colour.textMuted,
  fontFamily: tokens.type.family,
  fontWeight: tokens.type.weight.semibold,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  fontVariantNumeric: "tabular-nums",
  minWidth: 0,
  maxWidth: "100%",
  overflowWrap: "anywhere",
});

/** The filled part of the track, growing from the side the slider starts at. */
const fill = (towards: "left" | "right") =>
  `linear-gradient(to ${towards}, ${tokens.colour.accent} var(--slider-fill, 0%), transparent var(--slider-fill, 0%))`;

/**
 * The track. The filled part is a hard-stop gradient driven by `--slider-fill`,
 * which the element sets on itself and the track inherits, so no layout code
 * depends on absolute positioning. The edge is `controlBoundary` for 3:1
 * contrast.
 */
const track = {
  boxSizing: "border-box",
  height: tokens.space.xs,
  border: `1px solid ${tokens.colour.controlBoundary}`,
  borderRadius: tokens.radius.pill,
  backgroundColor: tokens.colour.surfaceRaised,
  backgroundImage: fill("right"),
} as const;

/** The track as it is drawn from the right, where a right-to-left page starts. */
const trackFromRight = { backgroundImage: fill("left") } as const;

/** The thumb: a 24px circle that the input's 44px height gives a target around. */
const thumb = {
  boxSizing: "border-box",
  width: tokens.size.icon,
  height: tokens.size.icon,
  border: `2px solid ${tokens.colour.accentContrast}`,
  borderRadius: tokens.radius.round,
  backgroundColor: tokens.colour.accentFill,
  boxShadow: tokens.shadow.floating,
  cursor: "grab",
  transitionProperty: "transform",
  transitionDuration: tokens.motion.duration.fast,
  transitionTimingFunction: tokens.motion.easing,
} as const;

/** The thumb under the pointer. */
const thumbHovered = { transform: "scale(1.1)" } as const;

/**
 * The range input, as tall as the minimum target so the track can be tapped
 * anywhere. The engines name their parts apart, so each rule is written once
 * for each: one rule for both would be dropped whole by the engine that does
 * not know one of the names. Chromium and Safari draw the thumb at the top of
 * a track that is shorter than it, so it takes a margin to sit in the middle.
 */
export const control = style({
  appearance: "none",
  boxSizing: "border-box",
  display: "block",
  width: "100%",
  height: tokens.size.minTarget,
  margin: 0,
  padding: 0,
  borderRadius: tokens.radius.control,
  backgroundColor: "transparent",
  cursor: "pointer",
  forcedColorAdjust: "none",
  selectors: {
    "&:focus-visible": focusRingStyle,
    "&:disabled": { cursor: "not-allowed", opacity: 0.5 },
    "&::-webkit-slider-runnable-track": track,
    "&::-moz-range-track": track,
    '[dir="rtl"] &::-webkit-slider-runnable-track': trackFromRight,
    '[dir="rtl"] &::-moz-range-track': trackFromRight,
    "&::-webkit-slider-thumb": {
      ...thumb,
      appearance: "none",
      marginBlockStart: `calc((${tokens.space.xs} - ${tokens.size.icon}) / 2)`,
    },
    "&::-moz-range-thumb": thumb,
    "&:disabled::-webkit-slider-thumb": { cursor: "not-allowed" },
    "&:disabled::-moz-range-thumb": { cursor: "not-allowed" },
  },
  "@media": {
    "(hover: hover)": {
      selectors: {
        "&:hover:not(:disabled)::-webkit-slider-thumb": thumbHovered,
        "&:hover:not(:disabled)::-moz-range-thumb": thumbHovered,
      },
    },
  },
});
