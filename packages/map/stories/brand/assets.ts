// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/// <reference types="vite/client" />
/**
 * The brand artwork, read from `docs/brand` and `docs/brand/exploration` as
 * raw strings at build time, so the files stay the one source and the page
 * makes no request for them.
 */
import directionALockup from "../../../../docs/brand/exploration/direction-a-hand-stacked-lockup.svg?raw";
import directionAMark from "../../../../docs/brand/exploration/direction-a-hand-stacked-mark.svg?raw";
import directionASmall from "../../../../docs/brand/exploration/direction-a-hand-stacked-small.svg?raw";
import directionBLockup from "../../../../docs/brand/exploration/direction-b-on-the-trail-lockup.svg?raw";
import directionBMark from "../../../../docs/brand/exploration/direction-b-on-the-trail-mark.svg?raw";
import directionBSmall from "../../../../docs/brand/exploration/direction-b-on-the-trail-small.svg?raw";
import directionCLockup from "../../../../docs/brand/exploration/direction-c-pointer-lockup.svg?raw";
import directionCMark from "../../../../docs/brand/exploration/direction-c-pointer-mark.svg?raw";
import directionCSmall from "../../../../docs/brand/exploration/direction-c-pointer-small.svg?raw";
import stonelingLost from "../../../../docs/brand/exploration/mascot-1-stoneling-lost.svg?raw";
import stonelingNeutral from "../../../../docs/brand/exploration/mascot-1-stoneling-neutral.svg?raw";
import stonelingPointing from "../../../../docs/brand/exploration/mascot-1-stoneling-pointing.svg?raw";
import waymarker from "../../../../docs/brand/exploration/mascot-2-waymarker.svg?raw";
import family from "../../../../docs/brand/exploration/mascot-3-family.svg?raw";
import previousMark from "../../../../docs/brand/exploration/previous-mark.svg?raw";
import lockupDark from "../../../../docs/brand/logo-lockup-dark.svg?raw";
import lockupLight from "../../../../docs/brand/logo-lockup-light.svg?raw";
import lockupOneColour from "../../../../docs/brand/logo-lockup-one-colour.svg?raw";
import lockupReversed from "../../../../docs/brand/logo-lockup-reversed.svg?raw";
import lockupStackedDark from "../../../../docs/brand/logo-lockup-stacked-dark.svg?raw";
import lockupStackedLight from "../../../../docs/brand/logo-lockup-stacked-light.svg?raw";
import mark from "../../../../docs/brand/logo-mark.svg?raw";
import markOneColour from "../../../../docs/brand/logo-mark-one-colour.svg?raw";
import markReversed from "../../../../docs/brand/logo-mark-reversed.svg?raw";
import markSmall from "../../../../docs/brand/logo-mark-small.svg?raw";

/** The mark the project used before the exploration, kept as history. */
export const PREVIOUS_MARK: string = previousMark;

/** The production files in `docs/brand`: the decided mark and its lockups. */
export const LOGO_ART = {
  /** The mark, four stones, for 64 pixels and above. */
  mark,
  /** The small cut, three stones, for 16 and 32 pixels. */
  small: markSmall,
  /** The mark in one colour, joints cut out. */
  markOneColour,
  /** The mark in white, joints cut out. */
  markReversed,
  /** The primary lockup, the mark beside the name, by theme. */
  lockup: { light: lockupLight, dark: lockupDark },
  /** The stacked lockup, the mark above the name, by theme. */
  stacked: { light: lockupStackedLight, dark: lockupStackedDark },
  /** The primary lockup in one colour. */
  lockupOneColour,
  /** The primary lockup in white. */
  lockupReversed,
} as const;

/** The files of one logo direction. */
export interface DirectionArt {
  /** The full mark, drawn for 64 pixels and above. */
  readonly mark: string;
  /** The cut for 16 and 32 pixels. */
  readonly small: string;
  /** The mark beside or above the name, as outlines. */
  readonly lockup: string;
}

/** The artwork of the three logo directions, by letter. */
export const DIRECTION_ART = {
  a: { mark: directionAMark, small: directionASmall, lockup: directionALockup },
  b: { mark: directionBMark, small: directionBSmall, lockup: directionBLockup },
  c: { mark: directionCMark, small: directionCSmall, lockup: directionCLockup },
} as const satisfies Record<string, DirectionArt>;

/** The artwork of the three mascot concepts. */
export const MASCOT_ART = {
  stoneling: {
    neutral: stonelingNeutral,
    pointing: stonelingPointing,
    lost: stonelingLost,
  },
  waymarker,
  family,
} as const;
