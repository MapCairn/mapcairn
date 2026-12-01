// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type DateTimeControlDefinition,
  FakeMessageCatalogue,
  SAMPLE_TIME_LAYER,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { dateTimeContent } from "./dateTimeContent";

const control = SAMPLE_TIME_LAYER.controls[0] as DateTimeControlDefinition;
// 12:00 UTC; the control is six hours behind, so 06:00 on the 9th is the newest slot.
const NOW = Date.UTC(2026, 10, 9, 12);
const messages = new FakeMessageCatalogue();

describe("dateTimeContent", () => {
  it("says what is shown and which slot is newest, in UTC", () => {
    const content = dateTimeContent(messages, control, "2026-11-09t0600", NOW);

    expect(content.status).toBe(
      "Showing 06:00 to 06:30 UTC on 9 November 2026. Newest available: 06:00 UTC on 9 November 2026. Newer times may not be out yet, so they are not offered.",
    );
  });

  it("names the group and carries the help line when the control has one", () => {
    const content = dateTimeContent(messages, control, "2026-11-09t0600", NOW);

    expect(content.label).toBe("Time shown");
    expect(content.description).toBe("Some half hours have no data.");
  });

  it("has no help line when the control has none", () => {
    const { description: _omitted, ...bare } = control;

    const content = dateTimeContent(messages, bare, "2026-11-09t0600", NOW);

    expect(content.description).toBeNull();
  });

  it("looks the labels and the status up by key, each with its own text", () => {
    const catalogue = new FakeMessageCatalogue({
      overrides: {
        "layers.time.date": "date-label",
        "layers.time.time": "time-label",
        "layers.time.status": "status {slot} / {newest}",
      },
    });

    const content = dateTimeContent(catalogue, control, "2026-11-09t0600", NOW);

    expect(content.dateLabel).toBe("date-label");
    expect(content.timeLabel).toBe("time-label");
    expect(content.status).toBe(
      "status 06:00 to 06:30 UTC on 9 November 2026 / 06:00 UTC on 9 November 2026",
    );
  });

  it("resolves the group name and the help line through the catalogue", () => {
    const keyed: DateTimeControlDefinition = {
      ...control,
      label: "layer.earthquakes.control.window.label",
      description: "layer.earthquakes.control.small.description",
    };
    const catalogue = new FakeMessageCatalogue({
      overrides: {
        "layer.earthquakes.control.window.label": "Tydperk",
        "layer.earthquakes.control.small.description": "Kleiner",
      },
    });

    const content = dateTimeContent(catalogue, keyed, "2026-11-09t0600", NOW);

    expect(content.label).toBe("Tydperk");
    expect(content.description).toBe("Kleiner");
  });

  it("bounds the date input by the first and the newest days", () => {
    const content = dateTimeContent(messages, control, "2026-11-09t0600", NOW);

    expect(content.min).toBe("2000-06-01");
    expect(content.max).toBe("2026-11-09");
  });

  it("shows the day and slot given, and offers the times that exist on that day", () => {
    const newest = dateTimeContent(messages, control, "2026-11-09t0600", NOW);
    const earlier = dateTimeContent(messages, control, "2026-11-01t2130", NOW);

    expect(newest.day).toBe("2026-11-09");
    expect(newest.value).toBe("2026-11-09t0600");
    expect(newest.slots).toHaveLength(13);
    expect(newest.slots.at(-1)).toEqual({
      value: "2026-11-09t0600",
      label: "06:00",
    });
    expect(earlier.day).toBe("2026-11-01");
    expect(earlier.slots).toHaveLength(48);
    expect(earlier.slots[0]).toEqual({
      value: "2026-11-01t0000",
      label: "00:00",
    });
  });

  it("moves its range with the time it is given", () => {
    const later = dateTimeContent(
      messages,
      control,
      "2026-11-09t0600",
      Date.UTC(2026, 10, 10, 12),
    );

    expect(later.max).toBe("2026-11-10");
    expect(later.status).toContain(
      "Newest available: 06:00 UTC on 10 November 2026",
    );
  });
});
