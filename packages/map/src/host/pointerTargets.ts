// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * The `data-chrome` name of the cursor readout. The readout element (`readoutPart`) carries it, and
 * {@link createPointerPosition} keeps the last position when the pointer leaves
 * the map for an element inside it.
 */
export const CURSOR_READOUT_CHROME = "map-readout";

/**
 * The `data-chrome` name of the credits popover (`CreditsElement`). It rises by
 * the height the readout gains when the cursor coordinates appear, so it can
 * come up under a resting pointer; {@link createPointerPosition} keeps the last
 * position when the pointer leaves the map for an element inside it.
 */
export const CREDITS_POPOVER_CHROME = "attribution-popover";

/** Matches the attribute the map region puts on its map host element. */
const MAP_HOST_SELECTOR = "[data-map-host]";

/** Matches the cursor readout, and the credits popover that rises over it. */
const CURSOR_READOUT_SELECTOR = `[data-chrome="${CURSOR_READOUT_CHROME}"], [data-chrome="${CREDITS_POPOVER_CHROME}"]`;

/** Whether a pointer event's other target is inside the map host. */
export function isMapHost(target: EventTarget | null): boolean {
  return (
    target instanceof Element && target.closest(MAP_HOST_SELECTOR) !== null
  );
}

/**
 * Whether a pointer event's other target is inside the cursor readout or the
 * credits popover, the two surfaces that can come up under a resting pointer.
 */
export function isCursorReadout(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest(CURSOR_READOUT_SELECTOR) !== null
  );
}
