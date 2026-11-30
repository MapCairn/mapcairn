// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { act, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Slider } from "./Slider";

/*
 * The slider's own behaviour is in `SliderElement.test.ts`. These cases cover
 * what the React part hands the element and takes back from it.
 */

const percent = (value: number) => `${value}%`;

/** Moves the range input as a drag or a key does, which sends `input`. */
function moveTo(value: number): void {
  const input = screen.getByRole("slider") as HTMLInputElement;
  input.value = String(value);
  act(() => {
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function Controlled({ initial = 50 }: { initial?: number }) {
  const [value, setValue] = useState(initial);
  return (
    <Slider
      label="Opacity"
      min={0}
      max={100}
      step={10}
      value={value}
      onValueChange={setValue}
      formatValue={percent}
      data-testid="opacity"
    />
  );
}

describe("Slider", () => {
  it("hands the label, range, value and formatter to the element", () => {
    render(<Controlled initial={30} />);

    const slider = screen.getByRole("slider", { name: "Opacity" });
    expect(slider.getAttribute("min")).toBe("0");
    expect(slider.getAttribute("max")).toBe("100");
    expect(slider.getAttribute("step")).toBe("10");
    expect(slider).toHaveValue("30");
    expect(slider.getAttribute("aria-valuetext")).toBe("30%");
    expect(screen.getByTestId("opacity-value").textContent).toBe("30%");
  });

  it("reports a plain number to its parent, which keeps it", () => {
    render(<Controlled />);

    moveTo(60);

    expect(screen.getByRole("slider")).toHaveValue("60");
    expect(screen.getByTestId("opacity-value").textContent).toBe("60%");
  });

  it("hands the parent the number the range moved to", () => {
    const onValueChange = vi.fn();
    render(
      <Slider
        label="Opacity"
        min={0}
        max={100}
        step={5}
        value={20}
        onValueChange={onValueChange}
        formatValue={percent}
      />,
    );

    moveTo(25);

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(25);
  });

  it("follows the value prop and stays as the parent has it", async () => {
    const props = {
      label: "Opacity",
      min: 0,
      max: 100,
      step: 1,
      onValueChange: vi.fn(),
      formatValue: percent,
    };
    const { rerender } = render(<Slider {...props} value={10} />);
    rerender(<Slider {...props} value={80} />);
    expect(screen.getByRole("slider")).toHaveValue("80");

    moveTo(20);

    await waitFor(() => expect(screen.getByRole("slider")).toHaveValue("80"));
  });

  it("hands a disabled slider to the element as a disabled input, which takes no click", () => {
    const onValueChange = vi.fn();
    render(
      <Slider
        label="Opacity"
        min={0}
        max={100}
        step={1}
        value={10}
        disabled
        onValueChange={onValueChange}
        formatValue={percent}
      />,
    );

    screen.getByRole("slider").click();
    screen.getByText("Opacity").click();

    expect(screen.getByRole("slider")).toBeDisabled();
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("passes data-testid to the wrapper and a class name through", () => {
    render(
      <Slider
        label="Opacity"
        min={0}
        max={1}
        step={0.1}
        value={0.5}
        onValueChange={vi.fn()}
        formatValue={String}
        data-testid="opacity"
        className="extra"
      />,
    );

    const wrapper = screen.getByTestId("opacity");
    expect(wrapper.className).toContain("extra");
    expect(wrapper.contains(screen.getByRole("slider"))).toBe(true);
  });
});

describe("Slider on a right-to-left page", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("dir");
  });

  it("hands the page's direction to the element", () => {
    document.documentElement.setAttribute("dir", "rtl");
    render(<Controlled />);

    expect(
      screen.getByRole("slider", { name: "Opacity" }).closest("[dir]"),
    ).toHaveAttribute("dir", "rtl");
  });
});
