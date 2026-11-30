// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  type DateTimeControlDefinition,
  FakeMessageCatalogue,
  SAMPLE_TIME_LAYER,
} from "@mapcairn/core";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { privateElements } from "../lit/privateElements";
import { ServicesProvider } from "../services";
import { LiveRegionProvider } from "../ui/LiveRegion";
import { DateTimeControl, type DateTimeControlProps } from "./DateTimeControl";
import type { DateTimeControlElement } from "./DateTimeControlElement";
import type { DateTimeContent } from "./dateTimeContent";

const control = SAMPLE_TIME_LAYER.controls[0] as DateTimeControlDefinition;
// 12:00 UTC; the control is six hours behind, so 06:00 on the 9th is the newest slot.
const NOW = Date.UTC(2026, 10, 9, 12);
const MINUTE = 60_000;

function setup(props: Partial<DateTimeControlProps> = {}) {
  const services = createFakeServices({
    messages: new FakeMessageCatalogue(),
  });
  const onChange = vi.fn();
  const all: DateTimeControlProps = {
    control,
    value: "2026-11-09t0600",
    now: NOW,
    disabled: false,
    onChange,
    testId: "time",
    ...props,
  };
  const tree = (current: DateTimeControlProps) => (
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <DateTimeControl {...current} />
      </LiveRegionProvider>
    </ServicesProvider>
  );
  const view = render(tree(all));
  return {
    onChange: all.onChange as ReturnType<typeof vi.fn>,
    rerenderWith: (next: Partial<DateTimeControlProps>) =>
      view.rerender(tree({ ...all, ...next })),
  };
}

const group = () => screen.getByRole("group", { name: "Time shown" });
const date = () => within(group()).getByLabelText("Date (UTC)");
const time = () =>
  within(group()).getByRole("combobox", { name: "Time (UTC)" });
const element = () => {
  const loaded = privateElements.state();
  const tag = loaded.status === "ready" ? loaded.value.dateTime : "";
  return document.querySelector(tag) as DateTimeControlElement;
};
const polite = () => screen.getByTestId("live-region-polite");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DateTimeControl", () => {
  it("draws the inputs through the private element, with their test ids", () => {
    setup();

    expect(element().localName).toMatch(/^mapcairn-date-time-/);
    expect(screen.getByTestId("time-date")).toBe(date());
    expect(screen.getByTestId("time-time")).toBe(time());
    expect(date()).toHaveValue("2026-11-09");
  });

  it("is disabled while the parent says so", () => {
    const { rerenderWith } = setup({ disabled: true });
    expect(group()).toBeDisabled();

    rerenderWith({ disabled: false });

    expect(group()).not.toBeDisabled();
  });

  it("gives two controls on a page ids of their own", () => {
    render(
      <ServicesProvider services={createFakeServices()}>
        <LiveRegionProvider>
          <DateTimeControl
            control={control}
            value="2026-11-09t0600"
            now={NOW}
            disabled={false}
            onChange={() => {}}
            testId="a"
          />
          <DateTimeControl
            control={control}
            value="2026-11-09t0600"
            now={NOW}
            disabled={false}
            onChange={() => {}}
            testId="b"
          />
        </LiveRegionProvider>
      </ServicesProvider>,
    );

    const ids = [...document.querySelectorAll("[id]")]
      .map((node) => node.id)
      .filter((id) => id.endsWith("-status"));
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it("draws nothing until the private elements have arrived, then draws", () => {
    const state = vi
      .spyOn(privateElements, "state")
      .mockReturnValue({ status: "loading" });
    const { rerenderWith } = setup();

    expect(screen.queryByRole("group")).toBeNull();

    state.mockRestore();
    rerenderWith({});

    expect(group()).toBeInTheDocument();
  });

  describe("choosing a day", () => {
    it("asks for that day at the time of day shown, and says nothing when the day has it", () => {
      const { onChange } = setup({ value: "2026-11-09t0530" });

      fireEvent.input(date(), { target: { value: "2026-11-01" } });

      expect(onChange).toHaveBeenCalledExactlyOnceWith("2026-11-01t0530");
      expect(polite()).toBeEmptyDOMElement();
    });

    it("asks for the time as it was requested and announces where the control moved it", async () => {
      const { onChange } = setup({ value: "2026-11-08t2130" });

      fireEvent.input(date(), { target: { value: "2026-11-09" } });

      expect(onChange).toHaveBeenCalledExactlyOnceWith("2026-11-09t2130");
      await waitFor(() =>
        expect(polite()).toHaveTextContent(
          "Time moved to 06:00 UTC on 9 November 2026, the nearest available.",
        ),
      );
    });

    it.each([
      ["emptied", ""],
      ["a year typed so far", "0002-11-09"],
      ["after the newest day", "2026-11-10"],
    ])("does not ask for a day that is %s, and says nothing", (_name, day) => {
      const { onChange } = setup();

      fireEvent.input(date(), { target: { value: day } });

      expect(onChange).not.toHaveBeenCalled();
      expect(polite()).toBeEmptyDOMElement();
    });

    it("builds the slot on the time shown now, not the one it was first drawn with", () => {
      const { onChange, rerenderWith } = setup({ value: "2026-11-08t2130" });

      rerenderWith({ value: "2026-11-08t0030" });
      fireEvent.input(date(), { target: { value: "2026-11-01" } });

      expect(onChange).toHaveBeenCalledExactlyOnceWith("2026-11-01t0030");
    });

    it("measures the days against the clock of the render, not the first", () => {
      const { onChange, rerenderWith } = setup();
      fireEvent.input(date(), { target: { value: "2026-11-10" } });
      expect(onChange).not.toHaveBeenCalled();

      rerenderWith({ now: Date.UTC(2026, 10, 10, 12) });
      fireEvent.input(date(), { target: { value: "2026-11-10" } });

      expect(onChange).toHaveBeenCalledExactlyOnceWith("2026-11-10t0600");
    });
  });

  describe("choosing a time", () => {
    it("asks for the slot chosen, as it is, and announces nothing", () => {
      const { onChange } = setup();

      fireEvent.change(time(), { target: { value: "2026-11-09t0530" } });

      expect(onChange).toHaveBeenCalledExactlyOnceWith("2026-11-09t0530");
      expect(polite()).toBeEmptyDOMElement();
    });

    it("goes to the callback of the latest render", () => {
      const first = vi.fn();
      const second = vi.fn();
      const { rerenderWith } = setup({ onChange: first });

      rerenderWith({ onChange: second });
      fireEvent.change(time(), { target: { value: "2026-11-09t0530" } });

      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledOnce();
    });
  });

  describe("what it hands the element", () => {
    const content = () => element().content as DateTimeContent;

    it("is the same content while the range, the slot and the words stand, however the clock moves", () => {
      const { rerenderWith } = setup();
      const first = content();

      rerenderWith({ now: NOW + MINUTE });
      rerenderWith({ now: NOW + 20 * MINUTE });

      expect(content()).toBe(first);
    });

    it("is new when the clock moves the newest slot", () => {
      const { rerenderWith } = setup();
      const first = content();

      rerenderWith({ now: NOW + 30 * MINUTE });

      expect(content()).not.toBe(first);
      expect(content().status).toContain("Newest available: 06:30 UTC");
    });

    it("is new when the slot changes", () => {
      const { rerenderWith } = setup();
      const first = content();

      rerenderWith({ value: "2026-11-09t0530" });

      expect(content()).not.toBe(first);
      expect(content().value).toBe("2026-11-09t0530");
    });

    it("is new when the definition changes", () => {
      const { rerenderWith } = setup();
      const first = content();

      rerenderWith({ control: { ...control, label: "Another name" } });

      expect(content()).not.toBe(first);
      expect(content().label).toBe("Another name");
    });

    it("does not draw the element again when the clock moves inside a slot", () => {
      const loaded = privateElements.state();
      const tag = loaded.status === "ready" ? loaded.value.dateTime : "";
      const prototype = customElements.get(tag)?.prototype as {
        render: () => unknown;
      };
      const drawing = vi.spyOn(prototype, "render");
      const { rerenderWith } = setup();
      const drawn = drawing.mock.calls.length;

      rerenderWith({ now: NOW + MINUTE });
      rerenderWith({ now: NOW + 2 * MINUTE });

      expect(drawing.mock.calls.length).toBe(drawn);
    });
  });
});
