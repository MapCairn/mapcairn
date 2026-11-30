// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceTimeMoved,
  type DateTimeControlDefinition,
  SAMPLE_TIME_LAYER,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { dayChange } from "./dayChange";

const control = SAMPLE_TIME_LAYER.controls[0] as DateTimeControlDefinition;
// 12:00 UTC; the control is six hours behind, so 06:00 on the 9th is the newest slot.
const NOW = Date.UTC(2026, 10, 9, 12);

describe("dayChange", () => {
  it("keeps the time of day on a day that has it, and says nothing", () => {
    expect(dayChange(control, "2026-11-09t0530", "2026-11-01", NOW)).toEqual({
      slot: "2026-11-01t0530",
      moved: null,
    });
  });

  it("asks for the time on the new day, and reports where the control moved it when the day lacks it", () => {
    expect(dayChange(control, "2026-11-08t2130", "2026-11-09", NOW)).toEqual({
      slot: "2026-11-09t2130",
      moved: announceTimeMoved("2026-11-09t0600"),
    });
  });

  it("asks for the day as it is, and says nothing, when the shown value has no time of day to keep", () => {
    expect(dayChange(control, "", "2026-11-01", NOW)).toEqual({
      slot: "2026-11-01",
      moved: null,
    });
  });

  it.each([
    ["an emptied input", ""],
    ["a year typed so far", "0002-11-09"],
    ["a day before the first", "1999-12-31"],
    ["a day after the newest", "2026-11-10"],
    ["a day that is not a date", "2026-13-45"],
  ])("is nothing for %s, a day the control does not offer", (_name, day) => {
    expect(dayChange(control, "2026-11-09t0600", day, NOW)).toBeNull();
  });

  it("accepts the first and the newest day, the edges of the range", () => {
    expect(dayChange(control, "2026-11-09t0600", "2000-06-01", NOW)?.slot).toBe(
      "2000-06-01t0600",
    );
    expect(dayChange(control, "2000-06-01t0600", "2026-11-09", NOW)?.slot).toBe(
      "2026-11-09t0600",
    );
  });

  it("measures the days against the time it is given", () => {
    const later = Date.UTC(2026, 10, 10, 12);

    expect(dayChange(control, "2026-11-09t0600", "2026-11-10", NOW)).toBeNull();
    expect(dayChange(control, "2026-11-09t0600", "2026-11-10", later)).toEqual({
      slot: "2026-11-10t0600",
      moved: null,
    });
  });
});
