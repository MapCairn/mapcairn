// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** Multiply degrees by this to get radians. Internal to core. */
export const DEGREES_TO_RADIANS = Math.PI / 180;

/** Multiply radians by this to get degrees. Internal to core. */
export const RADIANS_TO_DEGREES = 180 / Math.PI;

/** Degrees in a full turn. */
const FULL_TURN_DEGREES = 360;

/**
 * Brings a bearing into [0, 360). Internal to core, so the package does not
 * grow a general maths export; longitudes use `wrapLongitude`.
 */
export function wrapBearing(degrees: number): number {
  return (
    ((degrees % FULL_TURN_DEGREES) + FULL_TURN_DEGREES) % FULL_TURN_DEGREES
  );
}
