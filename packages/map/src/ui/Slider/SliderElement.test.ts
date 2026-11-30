// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import type { SliderElement } from "./SliderElement";

const tags = definePrivateElements();

const percent = (value: number) => `${value}%`;

interface SliderProperties {
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly value?: number;
  readonly disabled?: boolean;
  readonly testId?: string;
  readonly direction?: "ltr" | "rtl";
  readonly setValue?: (value: number) => void;
}

async function mountSlider(
  properties: SliderProperties = {},
): Promise<SliderElement> {
  const element = document.createElement(tags.slider) as SliderElement;
  element.label = "Opacity";
  element.controlId = "opacity-control";
  element.min = properties.min ?? 0;
  element.max = properties.max ?? 100;
  element.step = properties.step ?? 10;
  element.value = properties.value ?? 50;
  element.formatValue = percent;
  element.disabled = properties.disabled ?? false;
  element.testId = properties.testId;
  element.direction = properties.direction ?? "ltr";
  if (properties.setValue) {
    element.setValue = properties.setValue;
  }
  return mountElement(element);
}

const slider = () => screen.getByRole("slider", { name: "Opacity" });

/** Moves the range input as a drag or a key does, which sends `input`. */
function moveTo(value: number): void {
  const input = slider() as HTMLInputElement;
  input.value = String(value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("the private slider element", () => {
  afterEach(unmountElements);

  it("is a range input named by its label, with its range, value and value text", async () => {
    const element = await mountSlider();

    expect(element.shadowRoot).toBeNull();
    expect(slider().tagName).toBe("INPUT");
    expect(slider().getAttribute("type")).toBe("range");
    expect(screen.getByText("Opacity").tagName).toBe("LABEL");
    expect(slider().getAttribute("min")).toBe("0");
    expect(slider().getAttribute("max")).toBe("100");
    expect(slider().getAttribute("step")).toBe("10");
    expect(slider()).toHaveValue("50");
    expect(slider().getAttribute("aria-valuetext")).toBe("50%");
  });

  it("holds a fractional value in a range that is not the input's default", async () => {
    await mountSlider({ min: 0, max: 1, step: 0.25, value: 0.75 });

    expect(slider()).toHaveValue("0.75");
  });

  it("holds a value that only a range set before it allows", async () => {
    // Outside the input's default 0 to 100, so a value set before the range is
    // rounded to 100 and stays there.
    await mountSlider({ min: 100, max: 200, step: 10, value: 150 });

    expect(slider()).toHaveValue("150");
  });

  it("does not draw again when only the formatter is replaced", async () => {
    const element = await mountSlider({ value: 40 });
    const replaced = vi.fn(percent);

    element.formatValue = replaced;
    await element.updateComplete;

    expect(replaced).not.toHaveBeenCalled();
  });

  it("uses the formatter it has at the next draw", async () => {
    const element = await mountSlider({ value: 40 });

    element.formatValue = (value) => `${value} px`;
    element.value = 50;
    await element.updateComplete;

    expect(slider().getAttribute("aria-valuetext")).toBe("50 px");
  });

  it("shows the formatted value as visible text", async () => {
    await mountSlider({ value: 30, testId: "opacity" });

    expect(screen.getByTestId("opacity-value").textContent).toBe("30%");
  });

  it("is reached by Tab with no tabindex of its own", async () => {
    await mountSlider();

    expect(slider().hasAttribute("tabindex")).toBe(false);
  });

  it("reports a plain number through setValue as the range moves", async () => {
    const setValue = vi.fn();
    await mountSlider({ value: 20, setValue });

    moveTo(25);

    expect(setValue).toHaveBeenCalledExactlyOnceWith(25);
  });

  it("goes back to the value its parent keeps when the parent declines", async () => {
    const element = await mountSlider({ setValue: () => undefined });

    moveTo(80);
    await element.updateComplete;

    expect(slider()).toHaveValue("50");
    expect(slider().getAttribute("aria-valuetext")).toBe("50%");
  });

  it("follows the value its parent sets after construction", async () => {
    const element = await mountSlider({ value: 10, testId: "opacity" });

    element.value = 80;
    await element.updateComplete;

    expect(slider()).toHaveValue("80");
    expect(slider().getAttribute("aria-valuetext")).toBe("80%");
    expect(screen.getByTestId("opacity-value").textContent).toBe("80%");
  });

  it("is a disabled input when told to, which takes no click on it or its label", async () => {
    const setValue = vi.fn();
    const element = await mountSlider({ disabled: true, setValue });

    slider().click();
    screen.getByText("Opacity").click();

    expect(slider()).toBeDisabled();
    expect(setValue).not.toHaveBeenCalled();
    expect(slider()).toHaveValue("50");

    element.disabled = false;
    await element.updateComplete;
    expect(slider()).toBeEnabled();
  });

  it("sets the fill from the value as a share of the range", async () => {
    const element = await mountSlider({ min: 10, max: 20, step: 1, value: 15 });

    expect(element.style.getPropertyValue("--slider-fill")).toBe("50%");
  });

  it("keeps the fill inside the range when the value is out of bounds", async () => {
    const element = await mountSlider({ min: 0, max: 10, step: 1, value: 25 });
    expect(element.style.getPropertyValue("--slider-fill")).toBe("100%");

    element.value = -5;
    await element.updateComplete;
    expect(element.style.getPropertyValue("--slider-fill")).toBe("0%");
  });

  it("shows an empty fill for a degenerate range", async () => {
    const element = await mountSlider({ min: 5, max: 5, step: 1, value: 5 });

    expect(element.style.getPropertyValue("--slider-fill")).toBe("0%");
  });

  it("gives the element its test id and the range input the same with -track", async () => {
    const element = await mountSlider({ testId: "opacity" });

    expect(screen.getByTestId("opacity")).toBe(element);
    expect(screen.getByTestId("opacity-track")).toBe(slider());
    expect(element.contains(slider())).toBe(true);
  });

  it("carries no test id when none is set, or when it is taken away", async () => {
    const element = await mountSlider({ testId: "opacity" });

    element.testId = undefined;
    await element.updateComplete;

    expect(element.hasAttribute("data-testid")).toBe(false);
    expect(slider().hasAttribute("data-testid")).toBe(false);
    expect(element.querySelector("[data-testid]")).toBeNull();
  });

  it("takes the page's direction, so the range starts from that side", async () => {
    const element = await mountSlider({ direction: "rtl" });
    expect(element.getAttribute("dir")).toBe("rtl");

    element.direction = "ltr";
    await element.updateComplete;
    expect(element.getAttribute("dir")).toBe("ltr");
  });
});
