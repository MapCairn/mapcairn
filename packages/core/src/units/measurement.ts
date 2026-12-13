// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { message } from "../messages/formatMessage";
import type { Message, MessageCatalogue } from "../ports/messages";
import type { UnitSystem } from "../ports/settings";
import {
  metresToFeet,
  metresToKilometres,
  metresToMiles,
  squareMetresToAcres,
  squareMetresToHectares,
  squareMetresToSquareFeet,
  squareMetresToSquareKilometres,
  squareMetresToSquareMiles,
} from "./conversions";
import { AREA_SYMBOL_KEY, writeDistanceReading, writeReading } from "./reading";

/**
 * The units a distance can be shown in.
 */
export type DistanceUnit = "m" | "km" | "ft" | "mi";

/**
 * The units an area can be shown in.
 *
 * @internal
 */
export type AreaUnit = "m2" | "ha" | "km2" | "ft2" | "ac" | "mi2";

/**
 * A rounded measurement and the unit it is in.
 *
 * @internal
 */
export interface MeasurementReading<Unit extends string> {
  /** The measurement, rounded for reading. */
  readonly value: number;
  /** The unit the value is in. */
  readonly unit: Unit;
}

/**
 * The message key that names a distance unit in words, with the count it takes.
 */
export type DistanceUnitMessageKey =
  | "units.metre"
  | "units.kilometre"
  | "units.foot"
  | "units.mile";

/**
 * The message key that names an area unit in words, with the count it takes.
 */
export type AreaUnitMessageKey =
  | "units.squareMetre"
  | "units.hectare"
  | "units.squareKilometre"
  | "units.squareFoot"
  | "units.acre"
  | "units.squareMile";

const DISTANCE_UNIT_KEY = {
  m: "units.metre",
  km: "units.kilometre",
  ft: "units.foot",
  mi: "units.mile",
} as const satisfies Readonly<Record<DistanceUnit, DistanceUnitMessageKey>>;

const AREA_UNIT_KEY = {
  m2: "units.squareMetre",
  ha: "units.hectare",
  km2: "units.squareKilometre",
  ft2: "units.squareFoot",
  ac: "units.acre",
  mi2: "units.squareMile",
} as const satisfies Readonly<Record<AreaUnit, AreaUnitMessageKey>>;

const FEET_PER_TENTH_OF_A_MILE = 528;
const SQUARE_FEET_PER_TENTH_OF_AN_ACRE = 4356;
const ACRES_PER_SQUARE_MILE = 640;

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Two decimals under 10, one under 100, none above, so figures stay short. */
function roundForDisplay(value: number): number {
  if (value < 10) {
    return roundTo(value, 2);
  }
  if (value < 100) {
    return roundTo(value, 1);
  }
  return Math.round(value);
}

/**
 * Picks the unit and rounds a distance for display. Metric uses metres under
 * 1 km and kilometres above; imperial uses feet under 0.1 mi and miles above.
 * The unit is chosen from the rounded figure, so 999.6 m reads "1 km", not
 * "1,000 m".
 *
 * @internal
 */
export function readDistance(
  metres: number,
  units: UnitSystem,
): MeasurementReading<DistanceUnit> {
  if (units === "metric") {
    const wholeMetres = Math.round(metres);
    return wholeMetres < 1000
      ? { value: wholeMetres, unit: "m" }
      : { value: roundForDisplay(metresToKilometres(metres)), unit: "km" };
  }
  const wholeFeet = Math.round(metresToFeet(metres));
  return wholeFeet < FEET_PER_TENTH_OF_A_MILE
    ? { value: wholeFeet, unit: "ft" }
    : { value: roundForDisplay(metresToMiles(metres)), unit: "mi" };
}

/**
 * Picks the unit and rounds an area for display. Metric uses m² under 1 ha,
 * hectares under 1 km² and km² above; imperial uses ft² under 0.1 ac, acres
 * under 1 mi² and mi² above.
 *
 * @internal
 */
export function readArea(
  squareMetres: number,
  units: UnitSystem,
): MeasurementReading<AreaUnit> {
  if (units === "metric") {
    const wholeSquareMetres = Math.round(squareMetres);
    if (wholeSquareMetres < 10_000) {
      return { value: wholeSquareMetres, unit: "m2" };
    }
    if (squareMetres < 1_000_000) {
      return {
        value: roundForDisplay(squareMetresToHectares(squareMetres)),
        unit: "ha",
      };
    }
    return {
      value: roundForDisplay(squareMetresToSquareKilometres(squareMetres)),
      unit: "km2",
    };
  }
  const wholeSquareFeet = Math.round(squareMetresToSquareFeet(squareMetres));
  if (wholeSquareFeet < SQUARE_FEET_PER_TENTH_OF_AN_ACRE) {
    return { value: wholeSquareFeet, unit: "ft2" };
  }
  const acres = squareMetresToAcres(squareMetres);
  if (acres < ACRES_PER_SQUARE_MILE) {
    return { value: roundForDisplay(acres), unit: "ac" };
  }
  return {
    value: roundForDisplay(squareMetresToSquareMiles(squareMetres)),
    unit: "mi2",
  };
}

/**
 * Formats a distance with a short unit, for example "850 m", "1.25 km",
 * "328 ft" or "1.25 mi", as `catalogue` writes it: its figure format, its
 * `units.symbol.*` symbols and its `units.reading` order and spacing.
 */
export function formatDistance(
  metres: number,
  units: UnitSystem,
  catalogue: MessageCatalogue,
): string {
  const { value, unit } = readDistance(metres, units);
  return writeDistanceReading(catalogue, value, unit);
}

/**
 * Formats an area with a short unit, for example "850 m²", "1.25 ha",
 * "2.5 km²", "1,076 ft²", "1 ac" or "1.93 mi²", as `catalogue` writes it (see
 * {@link formatDistance}).
 */
export function formatArea(
  squareMetres: number,
  units: UnitSystem,
  catalogue: MessageCatalogue,
): string {
  const { value, unit } = readArea(squareMetres, units);
  return writeReading(catalogue, value, AREA_SYMBOL_KEY[unit]);
}

/**
 * A distance in a given unit as words, "1.25 kilometres": the unit's plural key with the count.
 *
 * @internal
 */
export function describeDistanceReading(
  value: number,
  unit: DistanceUnit,
): Message<DistanceUnitMessageKey> {
  return message(DISTANCE_UNIT_KEY[unit], { count: value });
}

/**
 * Describes a distance in words for a screen reader, for example
 * "1.25 kilometres" or "1 mile", as a message to format with the active
 * catalogue.
 *
 * @internal
 */
export function describeDistance(
  metres: number,
  units: UnitSystem,
): Message<DistanceUnitMessageKey> {
  const { value, unit } = readDistance(metres, units);
  return describeDistanceReading(value, unit);
}

/**
 * Describes an area in words for a screen reader, for example
 * "1.25 hectares" or "1 square mile", as a message to format with the active
 * catalogue.
 *
 * @internal
 */
export function describeArea(
  squareMetres: number,
  units: UnitSystem,
): Message<AreaUnitMessageKey> {
  const { value, unit } = readArea(squareMetres, units);
  return message(AREA_UNIT_KEY[unit], { count: value });
}
