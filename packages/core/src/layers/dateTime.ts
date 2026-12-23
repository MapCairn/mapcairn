// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { message } from "../messages/formatMessage";
import type { Message } from "../ports/messages";
import type { DateTimeBound, DateTimeControlDefinition } from "./definition";

/**
 * Pure helpers for the date and time control. A slot is written
 * `YYYY-MM-DDtHHMM` in UTC: link-safe, so it travels in a permalink, and
 * sortable as text. Every time here is UTC; the caller passes `now`.
 */

const MINUTE_MS = 60_000;
/**
 * Minutes in a day: a control's step must divide it.
 *
 * @internal
 */
export const MINUTES_PER_DAY = 1440;
/**
 * The furthest back a relative bound may reach, about a hundred years in
 * minutes, so a slot is always a date `Date` can write.
 *
 * @internal
 */
export const MAX_MINUTES_AGO = 52_596_000;
const SLOT = /^(\d{4}-\d{2}-\d{2})t(\d{2})(\d{2})$/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The start of a slot already known to be well formed, in milliseconds since the epoch. */
function startOf(value: string): number {
  return Date.parse(
    `${value.slice(0, 10)}T${value.slice(11, 13)}:${value.slice(13, 15)}:00Z`,
  );
}

/**
 * A slot's start in milliseconds since the epoch, or null when it is not a real UTC day and time.
 *
 * @internal
 */
export function slotTime(value: unknown): number | null {
  if (typeof value !== "string" || !SLOT.test(value)) {
    return null;
  }
  const time = startOf(value);
  return !Number.isNaN(time) && slotValue(time) === value ? time : null;
}

/**
 * Whether a value is a real UTC day and time written `YYYY-MM-DDtHHMM`.
 *
 * @internal
 */
export function isSlotValue(value: unknown): value is string {
  return slotTime(value) !== null;
}

/**
 * Writes a time as a slot, `YYYY-MM-DDtHHMM` in UTC, dropping seconds.
 *
 * @internal
 */
export function slotValue(time: number): string {
  const iso = new Date(time).toISOString();
  return `${iso.slice(0, 10)}t${iso.slice(11, 13)}${iso.slice(14, 16)}`;
}

/**
 * The ISO instant a provider names a slot by, such as `2026-11-11T14:30:00Z`. Expects a valid slot.
 *
 * @internal
 */
export function slotInstant(value: string): string {
  return `${new Date(startOf(value)).toISOString().slice(0, 19)}Z`;
}

/** Rounds a time down to the start of its slot. */
function floorToStep(time: number, stepMinutes: number): number {
  const step = stepMinutes * MINUTE_MS;
  return Math.floor(time / step) * step;
}

function boundTime(
  bound: DateTimeBound,
  stepMinutes: number,
  now: number,
): number {
  const time =
    typeof bound === "string"
      ? startOf(bound)
      : now - bound.minutesAgo * MINUTE_MS;
  return floorToStep(time, stepMinutes);
}

/**
 * The first and newest slots a control offers at `now`.
 *
 * @internal
 */
export function dateTimeRange(
  control: DateTimeControlDefinition,
  now: number,
): { readonly min: string; readonly max: string } {
  return {
    min: slotValue(boundTime(control.min, control.stepMinutes, now)),
    max: slotValue(boundTime(control.max, control.stepMinutes, now)),
  };
}

/** Rounds a time down to its slot and moves it inside the control's bounds at `now`. */
function clampSlot(
  control: DateTimeControlDefinition,
  time: number,
  now: number,
): string {
  const min = boundTime(control.min, control.stepMinutes, now);
  const max = boundTime(control.max, control.stepMinutes, now);
  const slot = floorToStep(time, control.stepMinutes);
  return slotValue(Math.min(Math.max(slot, min), max));
}

/**
 * The control's default slot at `now`, kept inside its bounds, since a
 * relative default can pass a fixed bound as time goes on.
 *
 * @internal
 */
export function defaultSlot(
  control: DateTimeControlDefinition,
  now: number,
): string {
  return clampSlot(
    control,
    boundTime(control.default, control.stepMinutes, now),
    now,
  );
}

/**
 * A slot the control offers for an untrusted value: rounded down to the step
 * and moved inside the bounds, or undefined when it is not a slot at all.
 *
 * @internal
 */
export function resolveSlot(
  control: DateTimeControlDefinition,
  value: string,
  now: number,
): string | undefined {
  const time = slotTime(value);
  return time === null ? undefined : clampSlot(control, time, now);
}

/**
 * One slot a day offers, with its start time as the label, such as `14:30`.
 *
 * @internal
 */
export interface DaySlot {
  /** The slot's value, as a date and time control stores it. */
  readonly value: string;
  /** The slot's start time as shown. */
  readonly label: string;
}

function timeLabel(value: string): string {
  return `${value.slice(11, 13)}:${value.slice(13, 15)}`;
}

/**
 * The slots the control offers on one UTC day (`YYYY-MM-DD`), earliest first:
 * the whole day, cut at the first and newest slots, and none outside them.
 *
 * @internal
 */
export function slotsOnDay(
  control: DateTimeControlDefinition,
  day: string,
  now: number,
): readonly DaySlot[] {
  const start = ISO_DAY.test(day) ? slotTime(`${day}t0000`) : null;
  if (start === null) {
    return [];
  }
  const min = boundTime(control.min, control.stepMinutes, now);
  const max = boundTime(control.max, control.stepMinutes, now);
  const slots: DaySlot[] = [];
  const count = MINUTES_PER_DAY / control.stepMinutes;
  for (let index = 0; index < count; index += 1) {
    const time = start + index * control.stepMinutes * MINUTE_MS;
    if (time >= min && time <= max) {
      const value = slotValue(time);
      slots.push({ value, label: timeLabel(value) });
    }
  }
  return slots;
}

/**
 * Words for a UTC day, such as "November 11, 2026". Expects a real `YYYY-MM-DD` day.
 *
 * @internal
 */
export function describeDay(day: string): Message<"format.day"> {
  return message("format.day", { date: new Date(`${day}T00:00:00Z`) });
}

/**
 * Words for when a slot starts, with its time zone, such as "14:30 UTC on November 11, 2026". Expects a valid slot.
 *
 * @internal
 */
export function describeSlotStart(value: string): Message<"format.timeOnDay"> {
  return message("format.timeOnDay", {
    time: message("format.utcTime", { time: timeLabel(value) }),
    day: describeDay(value.slice(0, 10)),
  });
}

/**
 * Words for the slot shown, with its time zone, such as "14:30 to 15:00 UTC on November 11, 2026". Expects a valid slot.
 *
 * @internal
 */
export function describeSlot(
  value: string,
  stepMinutes: number,
): Message<"format.timeOnDay"> {
  const end = slotValue(startOf(value) + stepMinutes * MINUTE_MS);
  return message("format.timeOnDay", {
    time: message("format.utcRange", {
      start: timeLabel(value),
      end: timeLabel(end),
    }),
    day: describeDay(value.slice(0, 10)),
  });
}
