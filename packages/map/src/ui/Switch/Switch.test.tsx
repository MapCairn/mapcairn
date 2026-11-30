// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Switch } from "./Switch";

/*
 * The switch's own behaviour is in `SwitchElement.test.ts`. These cases cover
 * what the React part hands the element and takes back from it.
 */

function Controlled({ initial = false }: { initial?: boolean }) {
  const [checked, setChecked] = useState(initial);
  return (
    <Switch
      label="Show scale"
      checked={checked}
      onCheckedChange={setChecked}
      data-testid="scale"
    />
  );
}

describe("Switch", () => {
  it("hands the label, description and state to the element", () => {
    render(
      <Switch
        label="Show scale"
        description="Adds a distance bar to the map."
        checked
        onCheckedChange={vi.fn()}
      />,
    );

    const control = screen.getByRole("switch", { name: "Show scale" });
    expect(control).toBeChecked();
    expect(control).toHaveAccessibleDescription(
      "Adds a distance bar to the map.",
    );
  });

  it("reports the next state to its parent, which keeps it", async () => {
    render(<Controlled />);
    const control = screen.getByRole("switch");
    const state = () => control.getAttribute("data-state");

    control.click();
    // `data-state` is drawn from what the parent kept, not from the box.
    await waitFor(() => expect(state()).toBe("checked"));
    expect(control).toBeChecked();

    screen.getByText("Show scale").click();
    await waitFor(() => expect(state()).toBe("unchecked"));
    expect(control).not.toBeChecked();
  });

  it("follows the checked prop when the parent changes it", () => {
    const { rerender } = render(
      <Switch label="Show scale" checked={false} onCheckedChange={vi.fn()} />,
    );
    expect(screen.getByRole("switch")).not.toBeChecked();

    rerender(<Switch label="Show scale" checked onCheckedChange={vi.fn()} />);

    expect(screen.getByRole("switch")).toBeChecked();
  });

  it("stays as the parent has it when the parent ignores a click", async () => {
    const onCheckedChange = vi.fn();
    render(
      <Switch
        label="Show scale"
        checked={false}
        onCheckedChange={onCheckedChange}
      />,
    );

    screen.getByRole("switch").click();

    expect(onCheckedChange).toHaveBeenCalledWith(true);
    await waitFor(() => expect(screen.getByRole("switch")).not.toBeChecked());
  });

  it("does not report a toggle when disabled", () => {
    const onCheckedChange = vi.fn();
    render(
      <Switch
        label="Show scale"
        checked={false}
        disabled
        onCheckedChange={onCheckedChange}
      />,
    );

    screen.getByRole("switch").click();
    screen.getByText("Show scale").click();

    expect(screen.getByRole("switch")).toBeDisabled();
    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it("gives each switch its own label association", () => {
    render(
      <>
        <Switch label="One" checked={false} onCheckedChange={vi.fn()} />
        <Switch label="Two" checked onCheckedChange={vi.fn()} />
      </>,
    );

    expect(screen.getByRole("switch", { name: "One" })).not.toBeChecked();
    expect(screen.getByRole("switch", { name: "Two" })).toBeChecked();
  });

  it("passes data-testid to the control and a class name to the row", () => {
    render(
      <Switch
        label="Show scale"
        checked={false}
        onCheckedChange={vi.fn()}
        data-testid="scale"
        className="extra"
      />,
    );

    expect(screen.getByTestId("scale")).toBe(screen.getByRole("switch"));
    expect(screen.getByTestId("scale-row").className).toContain("extra");
  });
});
