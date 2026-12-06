// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { CHROME_GAP_PX } from "../chromeSpacing";

/** Height of one control, in CSS pixels (the 48 px `size.control` token). */
const CONTROL_PX = 48;
/** One hairline between grouped buttons, plus the surface border. */
const HAIRLINE_PX = 1;
/** Zoom in and Zoom out. */
const ZOOM_CONTROLS = 2;
/** The divider between the two zoom buttons and the group's two borders. */
const ZOOM_HAIRLINES = 3;

/** The tools of the main group a host normally passes: Measure and Locate me. */
const DEFAULT_TOOL_COUNT = 2;

/**
 * The height the end stack needs to show the zoom group under the main
 * group: the tools shown (two by default: Measure and Locate me), the two zoom
 * controls, the gap between the groups and the hairlines (the dividers between
 * neighbours and the groups' borders), plus the compass and its gap while it
 * shows. With no control in the main group there is no group, so no gap and no
 * hairlines of its own. Below this, and only when the user has not chosen to
 * show zoom buttons, the zoom group yields.
 *
 * @param compassShown - The compass shows.
 * @param toolsShown - How many of Measure and Locate me show. Defaults to both.
 * @remarks The stack's own padding is not counted. It lives in its own file,
 *   with no styles, so that the browser tests can read it too.
 */
export function endStackMinHeightForZoom(
  compassShown: boolean,
  toolsShown = DEFAULT_TOOL_COUNT,
): number {
  const mainGroup =
    toolsShown === 0
      ? 0
      : toolsShown * (CONTROL_PX + HAIRLINE_PX) + HAIRLINE_PX + CHROME_GAP_PX;
  const zoomGroup = ZOOM_CONTROLS * CONTROL_PX + ZOOM_HAIRLINES * HAIRLINE_PX;
  const groups = mainGroup + zoomGroup;
  return compassShown ? groups + CONTROL_PX + CHROME_GAP_PX : groups;
}
