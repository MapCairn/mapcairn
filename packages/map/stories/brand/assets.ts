// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/// <reference types="vite/client" />
/**
 * The exploration artwork, read from `docs/brand/exploration` as raw strings
 * at build time, so the files stay the one source and the page makes no
 * request for them.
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
import currentMark from "../../../../docs/brand/logo-mark.svg?raw";

/** The mark the project uses now, `docs/brand/logo-mark.svg`, shown for comparison and never changed here. */
export const CURRENT_MARK: string = currentMark;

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
