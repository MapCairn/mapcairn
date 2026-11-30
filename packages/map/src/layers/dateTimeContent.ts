// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type DateTimeControlDefinition,
  type DaySlot,
  dateTimeRange,
  describeSlot,
  describeSlotStart,
  formatMessage,
  type MessageCatalogue,
  resolveText,
  slotsOnDay,
} from "@mapcairn/core";

/** What a date and time control shows, in the active language. */
export interface DateTimeContent {
  /** The group's visible name. */
  readonly label: string;
  /** The date input's label. */
  readonly dateLabel: string;
  /** The time select's label. */
  readonly timeLabel: string;
  /** The first day on offer, `YYYY-MM-DD`: the date input's `min`. */
  readonly min: string;
  /** The newest day on offer, `YYYY-MM-DD`: the date input's `max`. */
  readonly max: string;
  /** The day of the slot shown, `YYYY-MM-DD`. */
  readonly day: string;
  /** The slot shown, `YYYY-MM-DDtHHMM` in UTC. */
  readonly value: string;
  /** The times that exist on that day. */
  readonly slots: readonly DaySlot[];
  /** Which slot is shown and which is the newest, both in UTC. */
  readonly status: string;
  /** The control's help line, or null when it has none. */
  readonly description: string | null;
}

/** The length of a day, `YYYY-MM-DD`. */
const DAY_LENGTH = 10;

/**
 * Every word and choice of a date and time control, looked up in the
 * catalogue: the labels, the bounds of the date input, the times on the shown
 * day and the sentence that says which slot is shown and which is newest.
 *
 * @param messages The active catalogue.
 * @param control The date and time control.
 * @param value The slot shown, already resolved against the control.
 * @param now The clock's time, which fixes the newest slot on offer.
 */
export function dateTimeContent(
  messages: MessageCatalogue,
  control: DateTimeControlDefinition,
  value: string,
  now: number,
): DateTimeContent {
  const range = dateTimeRange(control, now);
  const day = value.slice(0, DAY_LENGTH);
  return {
    label: resolveText(messages, control.label),
    dateLabel: messages.t("layers.time.date", {}),
    timeLabel: messages.t("layers.time.time", {}),
    min: range.min.slice(0, DAY_LENGTH),
    max: range.max.slice(0, DAY_LENGTH),
    day,
    value,
    slots: slotsOnDay(control, day, now),
    status: messages.t("layers.time.status", {
      slot: formatMessage(messages, describeSlot(value, control.stepMinutes)),
      newest: formatMessage(messages, describeSlotStart(range.max)),
    }),
    description: control.description
      ? resolveText(messages, control.description)
      : null,
  };
}
