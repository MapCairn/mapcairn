// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { message } from "../messages/formatMessage";
import type { Message, MessageCatalog } from "../ports/messages";
import type { UnitSystem } from "../ports/settings";
import {
  feetToMeters,
  kilometersToMeters,
  metersToFeet,
  metersToKilometers,
  metersToMiles,
  milesToMeters,
} from "../units/conversions";
import {
  type DistanceUnit,
  describeDistanceReading,
} from "../units/measurement";
import { writeDistanceReading } from "../units/reading";

/**
 * What the scale bar needs to know.
 */
export interface ScaleBarInput {
  /** Ground resolution at the map center, in meters per pixel. */
  readonly metersPerPixel: number;
  /** The widest the bar may be, in CSS pixels. */
  readonly maxWidthPx: number;
  /** Whether the bar is labeled in metric or imperial units. */
  readonly units: UnitSystem;
  /** The catalog the visible label is written with: its digits, symbols and order. */
  readonly messages: MessageCatalog;
}

/** A scale bar ready to draw and to read aloud. */
export interface ScaleBar {
  /** Bar width in CSS pixels. Never more than `maxWidthPx`. */
  readonly widthPx: number;
  /** The distance the bar stands for, in `unit`. */
  readonly value: number;
  /** The unit of `value`. */
  readonly unit: DistanceUnit;
  /** Short visible text, for example "200 m". */
  readonly label: string;
  /** Spoken text, for example "Scale: 200 meters", as a message to format. */
  readonly accessibleLabel: Message<"scale.label">;
}

const NICE_MANTISSAS = [5, 2, 1] as const;

/** The largest 1, 2 or 5 times a power of ten that is no more than `max`. */
function niceStep(max: number): number {
  // The exponent only repeats if Math.log10 rounds up across a power of ten.
  for (let exponent = Math.floor(Math.log10(max)); ; exponent -= 1) {
    for (const mantissa of NICE_MANTISSAS) {
      const step = mantissa * 10 ** exponent;
      if (step <= max) {
        return step;
      }
    }
  }
}

function toMeters(value: number, unit: DistanceUnit): number {
  switch (unit) {
    case "km":
      return kilometersToMeters(value);
    case "ft":
      return feetToMeters(value);
    case "mi":
      return milesToMeters(value);
    default:
      return value;
  }
}

function buildScaleBar(
  value: number,
  unit: DistanceUnit,
  widthPx: number,
  messages: MessageCatalog,
): ScaleBar {
  return {
    widthPx,
    value,
    unit,
    label: writeDistanceReading(messages, value, unit),
    accessibleLabel: message("scale.label", {
      distance: describeDistanceReading(value, unit),
    }),
  };
}

/**
 * Chooses a round-number scale bar that fits in `maxWidthPx`.
 *
 * Steps are 1, 2 or 5 times a power of ten. Metric switches from meters to
 * kilometers at 1,000 m and imperial from feet to miles at one mile. When the
 * input cannot produce a bar (zero, negative or non-finite resolution or
 * width) it returns a zero-width bar instead of throwing.
 */
export function computeScaleBar(input: ScaleBarInput): ScaleBar {
  const { metersPerPixel, maxWidthPx, units, messages } = input;
  const maxMeters = metersPerPixel * maxWidthPx;
  if (!Number.isFinite(maxMeters) || maxMeters <= 0) {
    return buildScaleBar(0, units === "metric" ? "m" : "ft", 0, messages);
  }

  let unit: DistanceUnit;
  let maxInUnit: number;
  if (units === "metric") {
    const useKilometers = maxMeters >= 1000;
    unit = useKilometers ? "km" : "m";
    maxInUnit = useKilometers ? metersToKilometers(maxMeters) : maxMeters;
  } else {
    const useMiles = maxMeters >= milesToMeters(1);
    unit = useMiles ? "mi" : "ft";
    maxInUnit = useMiles ? metersToMiles(maxMeters) : metersToFeet(maxMeters);
  }

  const value = niceStep(maxInUnit);
  const widthPx = Math.min(maxWidthPx, toMeters(value, unit) / metersPerPixel);
  return buildScaleBar(value, unit, widthPx, messages);
}
