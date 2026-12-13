// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { chromeVar, chromeVars } from "./MapChrome/chromeVars";

/**
 * The height of the map's box, as a CSS length: what the chrome measured, or
 * the dynamic viewport height before the first measurement and in the server
 * skeleton, where the box is the page. The caps below follow the box, so a
 * short embed on a tall page is capped to its own height.
 */
export const CHROME_HEIGHT_CSS = chromeVar(chromeVars.height, "100dvh");

/**
 * The most of the box's height the bar or the draw toolbar may take, as a
 * fraction. Half: the idle draw toolbar is at most 41 percent of a 320 by 568
 * screen at the default text size, and the bar is no taller, so the default layouts never reach the cap, while at large text the
 * other half stays for the search pill, the end stack and the map. It lives in
 * a file with no styles so the browser tests can read it too.
 */
export const BOTTOM_ROW_MAX_SCREEN_SHARE = 0.5;

/** {@link BOTTOM_ROW_MAX_SCREEN_SHARE} as a CSS length of the box's height. */
export const BOTTOM_ROW_MAX_SCREEN_SHARE_CSS = `calc(${CHROME_HEIGHT_CSS} * ${BOTTOM_ROW_MAX_SCREEN_SHARE})`;
