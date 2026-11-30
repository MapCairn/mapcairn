// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import type { SwitchElement } from "./SwitchElement";

const tags = definePrivateElements();

interface SwitchProperties {
  readonly description?: string;
  readonly checked?: boolean;
  readonly disabled?: boolean;
  readonly testId?: string;
  readonly setChecked?: (checked: boolean) => void;
}

let made = 0;

async function mountSwitch(
  properties: SwitchProperties = {},
): Promise<SwitchElement> {
  made += 1;
  const element = document.createElement(tags.switch) as SwitchElement;
  element.label = "Show scale";
  element.controlId = `switch-${made}`;
  element.description = properties.description;
  element.checked = properties.checked ?? false;
  element.disabled = properties.disabled ?? false;
  element.testId = properties.testId;
  if (properties.setChecked) {
    element.setChecked = properties.setChecked;
  }
  return mountElement(element);
}

const control = () => screen.getByRole("switch", { name: "Show scale" });

describe("the private switch element", () => {
  afterEach(unmountElements);

  it("is a checkbox with the switch role, named by a real label, drawn in the light DOM", async () => {
    const element = await mountSwitch();

    expect(element.shadowRoot).toBeNull();
    expect(control().tagName).toBe("INPUT");
    expect(control().getAttribute("type")).toBe("checkbox");
    expect(screen.getByText("Show scale").tagName).toBe("LABEL");
    expect(control()).not.toBeChecked();
    expect(control().hasAttribute("tabindex")).toBe(false);
  });

  it("asks its parent to toggle when the label is clicked", async () => {
    const setChecked = vi.fn();
    await mountSwitch({ setChecked });

    screen.getByText("Show scale").click();

    expect(setChecked).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("asks its parent to turn it off when it is on", async () => {
    const setChecked = vi.fn();
    await mountSwitch({ checked: true, setChecked });

    control().click();

    expect(setChecked).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("toggles on Enter as well as on Space, which a checkbox does by itself", async () => {
    const setChecked = vi.fn();
    await mountSwitch({ setChecked });

    const enter = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    control().dispatchEvent(enter);
    expect(setChecked).toHaveBeenCalledExactlyOnceWith(true);
    expect(enter.defaultPrevented).toBe(true);

    const other = new KeyboardEvent("keydown", {
      key: "a",
      bubbles: true,
      cancelable: true,
    });
    control().dispatchEvent(other);
    expect(setChecked).toHaveBeenCalledOnce();
    expect(other.defaultPrevented).toBe(false);
  });

  it("toggles once for a held Enter", async () => {
    const setChecked = vi.fn();
    await mountSwitch({ setChecked });

    for (const repeat of [false, true, true]) {
      control().dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", repeat, bubbles: true }),
      );
    }

    expect(setChecked).toHaveBeenCalledOnce();
  });

  it.each(["ctrlKey", "metaKey", "altKey"] as const)(
    "leaves Enter with %s to the browser",
    async (modifier) => {
      const setChecked = vi.fn();
      await mountSwitch({ setChecked });
      const enter = new KeyboardEvent("keydown", {
        key: "Enter",
        [modifier]: true,
        bubbles: true,
        cancelable: true,
      });

      control().dispatchEvent(enter);

      expect(setChecked).not.toHaveBeenCalled();
      expect(enter.defaultPrevented).toBe(false);
    },
  );

  it("goes back to the state its parent keeps when the parent declines", async () => {
    const element = await mountSwitch({ setChecked: () => undefined });

    control().click();
    await element.updateComplete;

    expect(control()).not.toBeChecked();
    expect(control().getAttribute("data-state")).toBe("unchecked");
  });

  it("draws its state again when the parent turns it on after construction", async () => {
    const element = await mountSwitch();
    expect(control().getAttribute("data-state")).toBe("unchecked");

    element.checked = true;
    await element.updateComplete;

    expect(control()).toBeChecked();
    expect(control().getAttribute("data-state")).toBe("checked");
  });

  it("shows a tick on the thumb only when on, so the state is not colour or position alone", async () => {
    const element = await mountSwitch();
    const tickIn = () => element.querySelector("svg");
    expect(tickIn()).toBeNull();

    element.checked = true;
    await element.updateComplete;

    expect(tickIn()?.getAttribute("aria-hidden")).toBe("true");
  });

  it("describes the control with the description text", async () => {
    await mountSwitch({ description: "Adds a distance bar to the map." });

    expect(control()).toHaveAccessibleDescription(
      "Adds a distance bar to the map.",
    );
  });

  it("has no description relation when no description is given", async () => {
    await mountSwitch();

    expect(control().hasAttribute("aria-describedby")).toBe(false);
  });

  it("does not ask for a toggle when disabled, and marks the row", async () => {
    const setChecked = vi.fn();
    const element = await mountSwitch({ disabled: true, setChecked });

    expect(control()).toBeDisabled();
    expect(element.getAttribute("data-disabled")).toBe("true");
    control().click();
    screen.getByText("Show scale").click();
    expect(setChecked).not.toHaveBeenCalled();
  });

  it("marks an enabled row as not disabled", async () => {
    const element = await mountSwitch();

    expect(element.getAttribute("data-disabled")).toBe("false");
  });

  it("gives the control its test id and the row the same with -row", async () => {
    const element = await mountSwitch({ testId: "scale" });

    expect(screen.getByTestId("scale")).toBe(control());
    expect(screen.getByTestId("scale-row")).toBe(element);
  });

  it("carries no test id when none is set, or when it is taken away", async () => {
    const element = await mountSwitch({ testId: "scale" });

    element.testId = undefined;
    await element.updateComplete;

    expect(element.hasAttribute("data-testid")).toBe(false);
    expect(control().hasAttribute("data-testid")).toBe(false);
  });

  it("names each switch by its own label", async () => {
    await mountSwitch();
    made += 1;
    const other = document.createElement(tags.switch) as SwitchElement;
    other.label = "Show zoom buttons";
    other.controlId = `switch-${made}`;
    other.checked = true;
    await mountElement(other);

    expect(control()).not.toBeChecked();
    expect(
      screen.getByRole("switch", { name: "Show zoom buttons" }),
    ).toBeChecked();
  });
});
