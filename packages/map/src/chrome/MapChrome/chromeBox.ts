// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ChromeState } from "./chromeSession";

/** The tallest a box is that counts as short: the instruction line of the draw toolbar gives way and its rows sit closer. */
export const SHORT_BOX_MAX_HEIGHT = 640;

/** The tallest a box is that counts as landscape: little height, so the draw toolbar's footer sits beside its controls. */
export const LANDSCAPE_BOX_MAX_HEIGHT = 520;

/** The narrowest a box is that counts as landscape: width to spare for the footer beside the controls. */
export const LANDSCAPE_BOX_MIN_WIDTH = 640;

type BoxSize = Pick<ChromeState, "measured" | "width" | "height">;

/**
 * Whether the map's own box is short. The rules that depend on it follow the
 * box the chrome measures, not the page viewport, so a short embed on a tall
 * page gets them. False before the first measurement.
 */
export function isShortBox(size: BoxSize): boolean {
  return size.measured && size.height <= SHORT_BOX_MAX_HEIGHT;
}

/** Whether the map's own box is low and wide, like a phone on its side. False before the first measurement. */
export function isLandscapeBox(size: BoxSize): boolean {
  return (
    size.measured &&
    size.height <= LANDSCAPE_BOX_MAX_HEIGHT &&
    size.width >= LANDSCAPE_BOX_MIN_WIDTH
  );
}
