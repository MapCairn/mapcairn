// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * Selectors for a style inside a short or a landscape map box. The chrome
 * writes `data-short` and `data-landscape` on its root from the box it
 * measured (`isShortBox`, `isLandscapeBox`), so these rules follow the box
 * and not the page viewport, which a media query would.
 */
export const inShortBox = '[data-chrome-root][data-short="true"] &';

/** The root of a landscape box, for a selector that goes on from it to a sibling or a descendant. */
export const landscapeBox = '[data-chrome-root][data-landscape="true"]';

/** See {@link inShortBox}. */
export const inLandscapeBox = `${landscapeBox} &`;
