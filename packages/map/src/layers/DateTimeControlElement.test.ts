// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type DateTimeControlDefinition,
  FakeMessageCatalogue,
  SAMPLE_TIME_LAYER,
} from "@mapcairn/core";
import { fireEvent, screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../elementTestUtils";
import { definePrivateElements } from "../lit/elements";
import { nativeInput } from "../ui/NativeInput/NativeInput.css";
import { nativeSelectProblems } from "../ui/NativeInput/nativeSelectProblems";
import type { DateTimeControlElement } from "./DateTimeControlElement";
import { type DateTimeContent, dateTimeContent } from "./dateTimeContent";
import { field, muted, timeField, timeInputs, timeLegend } from "./Layers.css";

const tags = definePrivateElements();
const control = SAMPLE_TIME_LAYER.controls[0] as DateTimeControlDefinition;
// 12:00 UTC; the control is six hours behind, so 06:00 on the 9th is the newest slot.
const NOW = Date.UTC(2026, 10, 9, 12);
const contentAt = (value: string, definition = control) =>
  dateTimeContent(new FakeMessageCatalogue(), definition, value, NOW);

interface TimeProperties {
  readonly content?: DateTimeContent;
  readonly disabled?: boolean;
  readonly controlId?: string;
  readonly changeDay?: (day: string) => void;
  readonly changeTime?: (slot: string) => void;
}

async function mountTime(
  properties: TimeProperties = {},
): Promise<DateTimeControlElement> {
  const element = document.createElement(
    tags.dateTime,
  ) as DateTimeControlElement;
  element.content = properties.content ?? contentAt("2026-11-09t0600");
  element.disabled = properties.disabled ?? false;
  element.controlId = properties.controlId ?? "time-1";
  element.testId = "layer-control-sample-rain-time";
  if (properties.changeDay) {
    element.changeDay = properties.changeDay;
  }
  if (properties.changeTime) {
    element.changeTime = properties.changeTime;
  }
  return mountElement(element);
}

const group = () => screen.getByRole("group", { name: "Time shown" });
const date = () =>
  within(group()).getByLabelText("Date (UTC)") as HTMLInputElement;
const time = () =>
  within(group()).getByRole("combobox", {
    name: "Time (UTC)",
  }) as HTMLSelectElement;
const labels = () =>
  within(time())
    .getAllByRole("option")
    .map((option) => option.textContent);

describe("the private date and time element", () => {
  afterEach(unmountElements);

  it("is a group named by its legend, with the date and the time inside, drawn in the light DOM", async () => {
    const element = await mountTime();

    expect(group().tagName).toBe("FIELDSET");
    expect(group().className).toBe(timeField);
    expect(group().parentElement).toBe(element);
    expect(group().querySelector("legend")?.className).toBe(timeLegend);
    expect(group().querySelector(`.${timeInputs}`)).not.toBeNull();
    expect(date().closest("label")?.className).toBe(field);
    expect(time().closest("label")?.className).toBe(field);
    expect(date().className).toBe(nativeInput);
    expect(nativeSelectProblems(time())).toEqual([]);
    expect(element.shadowRoot).toBeNull();
    expect(element.hasAttribute("style")).toBe(false);
  });

  it("draws the test ids of the two inputs from its own", async () => {
    await mountTime();

    expect(screen.getByTestId("layer-control-sample-rain-time-date")).toBe(
      date(),
    );
    expect(screen.getByTestId("layer-control-sample-rain-time-time")).toBe(
      time(),
    );
  });

  it("shows the day in a date input bounded by the first and newest days", async () => {
    await mountTime();

    expect(date().getAttribute("type")).toBe("date");
    expect(date()).toHaveAttribute("min", "2000-06-01");
    expect(date()).toHaveAttribute("max", "2026-11-09");
    expect(date()).toHaveValue("2026-11-09");
  });

  it("lists only the times of the shown day, and selects the shown slot", async () => {
    await mountTime();

    expect(labels()).toHaveLength(13);
    expect(labels().at(-1)).toBe("06:00");
    expect(time()).toHaveValue("2026-11-09t0600");
    expect(time().selectedOptions[0]?.textContent).toBe("06:00");
  });

  it("selects the shown slot on its first draw even when earlier times come before it", async () => {
    await mountTime({ content: contentAt("2026-11-01t2130") });

    expect(labels()).toHaveLength(48);
    expect(time()).toHaveValue("2026-11-01t2130");
  });

  it("says which slot is shown and which is newest, and describes both inputs with it and the help line", async () => {
    await mountTime();

    const status = group().querySelector(`p.${muted}`);
    expect(status).toHaveTextContent(
      "Showing 06:00 to 06:30 UTC on 9 November 2026. Newest: 06:00 UTC on 9 November 2026.",
    );
    expect(group()).toHaveTextContent("Some half hours have no data.");
    expect(date()).toHaveAccessibleDescription(
      /Showing 06:00 to 06:30 UTC.*Some half hours have no data\./,
    );
    expect(time()).toHaveAccessibleDescription(
      /Newest.*Some half hours have no data\./,
    );
  });

  it("describes the inputs with the status alone when the control has no help line", async () => {
    const { description: _omitted, ...bare } = control;
    await mountTime({ content: contentAt("2026-11-09t0600", bare) });

    expect(time()).toHaveAccessibleDescription(
      "Showing 06:00 to 06:30 UTC on 9 November 2026. Newest: 06:00 UTC on 9 November 2026.",
    );
    expect(date().getAttribute("aria-describedby")).toBe("time-1-status");
  });

  it("makes its ids from the one it was given, so two controls on a page never share one", async () => {
    await mountTime({ controlId: "a" });
    const other = await mountTime({ controlId: "b" });

    const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(other.querySelector("#b-status")).not.toBeNull();
    expect(other.querySelector("#b-description")).not.toBeNull();
  });

  it("draws the words it was given, and again when they change", async () => {
    const element = await mountTime();

    element.content = {
      ...contentAt("2026-11-09t0600"),
      label: "Tyd",
      dateLabel: "Datum",
      timeLabel: "Tyd van die dag",
      status: "Nuwe status",
      description: null,
    };
    await element.updateComplete;

    const renamed = screen.getByRole("group", { name: "Tyd" });
    expect(within(renamed).getByLabelText("Datum")).toBe(
      renamed.querySelector("input[type=date]"),
    );
    expect(within(renamed).getByLabelText("Tyd van die dag")).toBe(
      renamed.querySelector("select"),
    );
    expect(renamed).toHaveTextContent("Nuwe status");
    expect(renamed).not.toHaveTextContent("Some half hours have no data.");
  });

  it("is disabled as a whole, not hidden, while the parent says so", async () => {
    const element = await mountTime({ disabled: true });

    expect(group()).toBeDisabled();
    expect(date()).toBeDisabled();
    expect(time()).toBeDisabled();

    element.disabled = false;
    await element.updateComplete;

    expect(group()).not.toBeDisabled();
    expect(date()).not.toBeDisabled();
  });

  describe("the date", () => {
    it("reports each day typed, and shows it as a draft while the parent keeps the old one", async () => {
      const changeDay = vi.fn();
      await mountTime({ changeDay });

      // Typing a year digit by digit passes through years nobody means.
      for (const draft of ["0002-11-05", "0020-11-05", "0202-11-05"]) {
        fireEvent.input(date(), { target: { value: draft } });
        expect(changeDay).toHaveBeenLastCalledWith(draft);
      }

      expect(changeDay).toHaveBeenCalledTimes(3);
    });

    it("keeps showing the draft until the input is left, then shows the day it has", async () => {
      const element = await mountTime({ changeDay: vi.fn() });

      fireEvent.focus(date());
      fireEvent.input(date(), { target: { value: "2029-11-05" } });
      await element.updateComplete;
      expect(date()).toHaveValue("2029-11-05");

      fireEvent.blur(date());
      await element.updateComplete;

      expect(date()).toHaveValue("2026-11-09");
    });

    it("shows the day the parent chose, once the draft is dropped", async () => {
      const element = await mountTime({ changeDay: vi.fn() });
      fireEvent.input(date(), { target: { value: "2026-11-01" } });
      await element.updateComplete;

      element.content = contentAt("2026-11-01t0600");
      fireEvent.blur(date());
      await element.updateComplete;

      expect(date()).toHaveValue("2026-11-01");
      expect(labels()).toHaveLength(48);
    });

    it("does nothing on a day typed before the parent has set a callback", async () => {
      await mountTime();

      expect(() =>
        fireEvent.input(date(), { target: { value: "2026-11-01" } }),
      ).not.toThrow();
    });

    it("calls the callback the parent has set last", async () => {
      const first = vi.fn();
      const second = vi.fn();
      const element = await mountTime({ changeDay: first });

      element.changeDay = second;
      fireEvent.input(date(), { target: { value: "2026-11-01" } });

      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledExactlyOnceWith("2026-11-01");
    });

    it("reports an emptied input too, which the parent ignores", async () => {
      const changeDay = vi.fn();
      await mountTime({ changeDay });

      fireEvent.input(date(), { target: { value: "" } });

      expect(changeDay).toHaveBeenCalledExactlyOnceWith("");
    });
  });

  describe("the time", () => {
    it("reports the slot that was chosen", async () => {
      const changeTime = vi.fn();
      await mountTime({ changeTime });

      fireEvent.change(time(), { target: { value: "2026-11-09t0530" } });

      expect(changeTime).toHaveBeenCalledExactlyOnceWith("2026-11-09t0530");
    });

    it("goes back to the slot the parent still has when it keeps the old one", async () => {
      const element = await mountTime({ changeTime: vi.fn() });

      fireEvent.change(time(), { target: { value: "2026-11-09t0530" } });
      await element.updateComplete;

      expect(time()).toHaveValue("2026-11-09t0600");
    });

    it("shows the slot the parent chose when it takes the new one", async () => {
      const element = await mountTime();
      element.changeTime = (slot) => {
        element.content = contentAt(slot);
      };

      fireEvent.change(time(), { target: { value: "2026-11-09t0530" } });
      await element.updateComplete;

      expect(time()).toHaveValue("2026-11-09t0530");
      expect(group()).toHaveTextContent("Showing 05:30 to 06:00 UTC");
    });

    it("follows a new slot from the parent, and lists the times of a new day", async () => {
      const element = await mountTime();

      element.content = contentAt("2026-11-01t2130");
      await element.updateComplete;

      expect(time()).toHaveValue("2026-11-01t2130");
      expect(labels()).toHaveLength(48);
      expect(labels()[0]).toBe("00:00");
    });

    it("does nothing on a choice before the parent has set a callback", async () => {
      await mountTime();

      expect(() =>
        fireEvent.change(time(), { target: { value: "2026-11-09t0530" } }),
      ).not.toThrow();
    });

    it("calls the callback the parent has set last", async () => {
      const first = vi.fn();
      const second = vi.fn();
      const element = await mountTime({ changeTime: first });

      element.changeTime = second;
      fireEvent.change(time(), { target: { value: "2026-11-09t0530" } });

      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledExactlyOnceWith("2026-11-09t0530");
    });
  });
});
