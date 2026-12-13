// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import {
  BOTTOM_ROW_MAX_SCREEN_SHARE_CSS,
  CHROME_HEIGHT_CSS,
} from "./bottomRowCap";
import { MORE_CUE_ROOM } from "./moreCue.css";

/**
 * What the rest of the chrome needs in a box with the bar or the draw
 * toolbar along the bottom edge (the draw toolbar builds its own cap from it),
 * in the same units it is drawn in, so it grows
 * with the text size: the screen inset above and below, the search pill and one
 * end stack button (a control each), the credits button, the three gaps between
 * the rows (search, end stack, credits, bar) and the end stack's own padding.
 * Whatever is left over is the most the bar can have while the end stack keeps
 * room for one button.
 */
export const roomForRestOfChrome = [
  `2 * ${tokens.space.inset}`,
  `2 * ${tokens.size.control}`,
  tokens.size.minTarget,
  `3 * ${tokens.space.sm}`,
  `2 * ${tokens.space.xs}`,
].join(" + ");

/**
 * The height cap of whatever takes the bottom edge: half the screen, or less on
 * a screen so short, or text so large, that the end stack would be left without
 * room for a button. Beyond it the box scrolls inside itself, so at large text
 * it never grows over the map and the controls above it. The floor keeps one
 * row of controls, and the cue under it, showing whatever the screen.
 */
export const bottomRowMaxBlockSize = `max(calc(${tokens.size.control} + ${tokens.space.xs} * 2 + ${MORE_CUE_ROOM}), min(${BOTTOM_ROW_MAX_SCREEN_SHARE_CSS}, calc(${CHROME_HEIGHT_CSS} - (${roomForRestOfChrome}))))`;
