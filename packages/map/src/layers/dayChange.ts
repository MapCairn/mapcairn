// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceTimeMoved,
  type DateTimeControlDefinition,
  type Message,
  resolveSlot,
  slotsOnDay,
} from "@mapcairn/core";

/** Where the time ended up when a person chose a day. */
export interface DayChange {
  /** The slot to ask the layer for: the chosen day with the time of day it had. */
  readonly slot: string;
  /** What to announce when the control moved the time, because the new day has no such slot; otherwise null. */
  readonly moved: Message | null;
}

/** The part of a slot after its day, `tHHMM`. */
const TIME_OF_DAY_FROM = 10;

/**
 * What choosing a day does to the shown slot. Changing the day keeps the time
 * of day, and the layer is asked for that slot as it was requested: the
 * control resolves it to the nearest slot the day has, and `moved` says so
 * when that is a different time. A day the control does not offer (an emptied
 * input, a year typed so far, a day outside the range, text that is not a
 * date) changes nothing.
 *
 * @param control The date and time control.
 * @param value The slot shown now.
 * @param day The day chosen, `YYYY-MM-DD`, as a native date input reports it.
 * @param now The clock's time, which fixes the newest day on offer.
 * @returns The change, or null when the day is not one the control offers.
 */
export function dayChange(
  control: DateTimeControlDefinition,
  value: string,
  day: string,
  now: number,
): DayChange | null {
  if (slotsOnDay(control, day, now).length === 0) {
    return null;
  }
  const slot = `${day}${value.slice(TIME_OF_DAY_FROM)}`;
  // The day is one the control offers, so the slot always resolves.
  const resolved = resolveSlot(control, slot, now) ?? slot;
  return {
    slot,
    moved: resolved === slot ? null : announceTimeMoved(resolved),
  };
}
