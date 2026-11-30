// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { type DateTimeControlDefinition, dateTimeRange } from "@mapcairn/core";
import { useId, useMemo } from "react";
import { PrivatePart } from "../lit/PrivatePart";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import { elementHost } from "../panels/Section/Section.css";
import { useMessages } from "../services";
import { useAnnounce } from "../ui/LiveRegion";
import type { DateTimeControlElement } from "./DateTimeControlElement";
import { dateTimeContent } from "./dateTimeContent";
import { dayChange } from "./dayChange";

/** Props for {@link DateTimeControl}. */
export interface DateTimeControlProps {
  readonly control: DateTimeControlDefinition;
  /** The current slot, `YYYY-MM-DDtHHMM` in UTC, already resolved against the control. */
  readonly value: string;
  /** The clock's time, which fixes the newest slot on offer. */
  readonly now: number;
  readonly disabled: boolean;
  readonly onChange: (value: string) => void;
  readonly testId: string;
}

/**
 * A UTC date and a time of day on the control's step: a native date input
 * bounded by the first and newest days, and a native select that lists only
 * the times that exist on the chosen day. Words under them say which slot is
 * shown and which is the newest, both in UTC, and describe both inputs.
 * Changing the day keeps the time of day; a time the new day does not have
 * yet is moved to the nearest one it has, and that move is announced
 * politely, because the inputs alone would not say so. A day being typed is
 * a draft until it is one the control offers, so the years a browser passes
 * through while a year is typed digit by digit (0002, 0020, 0202) are never
 * committed or announced; leaving the input drops a draft it never accepted.
 *
 * @remarks The inputs are drawn by a private element
 *   (`DateTimeControlElement`); this part looks the words up
 *   (`dateTimeContent`), decides what a day does (`dayChange`), announces a
 *   move and hands the element its content and callbacks.
 */
export function DateTimeControl({
  control,
  value,
  now,
  disabled,
  onChange,
  testId,
}: DateTimeControlProps) {
  const announce = useAnnounce();
  const messages = useMessages();
  const controlId = useId();
  const elements = useLoadedPrivateElements();
  const range = dateTimeRange(control, now);
  // The clock changes on every render, but what it decides is the range: while
  // the first and newest slots stand, the content is the same, so a new object
  // would draw the control again on every commit for nothing.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `now` matters only through the range, which is a dependency.
  const content = useMemo(
    () => dateTimeContent(messages, control, value, now),
    [messages, control, value, range.min, range.max],
  );

  const changeDay = (day: string) => {
    const change = dayChange(control, value, day, now);
    if (change === null) {
      return;
    }
    onChange(change.slot);
    if (change.moved !== null) {
      announce(change.moved);
    }
  };

  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<DateTimeControlElement>
      tag={elements.value.dateTime}
      className={elementHost}
      configure={(inputs) => {
        inputs.content = content;
        inputs.disabled = disabled;
        inputs.controlId = controlId;
        inputs.testId = testId;
        inputs.changeDay = changeDay;
        inputs.changeTime = onChange;
      }}
    />
  );
}
