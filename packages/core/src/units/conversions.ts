// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
const METERS_PER_FOOT = 0.3048;
const METERS_PER_MILE = 1609.344;
const SQUARE_METERS_PER_SQUARE_FOOT = METERS_PER_FOOT ** 2;
const SQUARE_METERS_PER_ACRE = 4046.8564224;
const SQUARE_METERS_PER_SQUARE_MILE = METERS_PER_MILE ** 2;
const SQUARE_METERS_PER_HECTARE = 10_000;
const SQUARE_METERS_PER_SQUARE_KILOMETER = 1_000_000;

/**
 * Converts meters to international feet.
 *
 * @internal
 */
export function metersToFeet(meters: number): number {
  return meters / METERS_PER_FOOT;
}

/**
 * Converts meters to international miles.
 *
 * @internal
 */
export function metersToMiles(meters: number): number {
  return meters / METERS_PER_MILE;
}

/**
 * Converts meters to kilometers.
 *
 * @internal
 */
export function metersToKilometers(meters: number): number {
  return meters / 1000;
}

/**
 * Converts kilometers to meters.
 *
 * @internal
 */
export function kilometersToMeters(kilometers: number): number {
  return kilometers * 1000;
}

/**
 * Converts international feet to meters.
 *
 * @internal
 */
export function feetToMeters(feet: number): number {
  return feet * METERS_PER_FOOT;
}

/**
 * Converts international miles to meters.
 *
 * @internal
 */
export function milesToMeters(miles: number): number {
  return miles * METERS_PER_MILE;
}

/**
 * Converts square meters to square feet.
 *
 * @internal
 */
export function squareMetersToSquareFeet(squareMeters: number): number {
  return squareMeters / SQUARE_METERS_PER_SQUARE_FOOT;
}

/**
 * Converts square meters to acres.
 *
 * @internal
 */
export function squareMetersToAcres(squareMeters: number): number {
  return squareMeters / SQUARE_METERS_PER_ACRE;
}

/**
 * Converts square meters to square miles.
 *
 * @internal
 */
export function squareMetersToSquareMiles(squareMeters: number): number {
  return squareMeters / SQUARE_METERS_PER_SQUARE_MILE;
}

/**
 * Converts square meters to hectares.
 *
 * @internal
 */
export function squareMetersToHectares(squareMeters: number): number {
  return squareMeters / SQUARE_METERS_PER_HECTARE;
}

/**
 * Converts square meters to square kilometers.
 *
 * @internal
 */
export function squareMetersToSquareKilometers(squareMeters: number): number {
  return squareMeters / SQUARE_METERS_PER_SQUARE_KILOMETER;
}
