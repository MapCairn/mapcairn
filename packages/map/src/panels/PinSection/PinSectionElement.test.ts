// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { screen } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import type { PinSectionElement } from "./PinSectionElement";
import { pinSectionContent } from "./pinSectionContent";

const tags = definePrivateElements();
const content = pinSectionContent(new FakeMessageCatalogue());

async function mountPin(hasPin: boolean, headingLevel: 2 | 3 | 4 | 5 | 6 = 3) {
  const element = document.createElement(tags.pin) as PinSectionElement;
  const calls = { dropPin: vi.fn(), showPin: vi.fn() };
  element.headingId = "pin-heading";
  element.headingLevel = headingLevel;
  element.content = content;
  element.hasPin = hasPin;
  element.dropPin = calls.dropPin;
  element.showPin = calls.showPin;
  await mountElement(element);
  return { element, calls };
}

describe("the private pin section element", () => {
  afterEach(unmountElements);

  it("is a region named Pin with an h3, drawn in the light DOM with its test id", async () => {
    const { element } = await mountPin(false);

    const region = screen.getByRole("region", { name: "Pin" });
    expect(region).toBe(screen.getByTestId("sheet-section-pin"));
    expect(region.parentElement).toBe(element);
    expect(element.shadowRoot).toBeNull();
    expect(screen.getByRole("heading", { name: "Pin", level: 3 })).toBe(
      element.heading,
    );
    expect(element.heading?.getAttribute("tabindex")).toBe("-1");
  });

  it("follows the heading level it is given", async () => {
    await mountPin(true, 4);

    expect(screen.getByRole("heading", { name: "Pin", level: 4 })).toBeTruthy();
    expect(screen.getAllByRole("heading")).toHaveLength(1);
  });

  it("drops a pin from the button, with or without one on the map", async () => {
    const { element, calls } = await mountPin(false);
    const button = screen.getByRole("button", {
      name: "Drop pin at map centre",
    });
    expect(button).toBe(screen.getByTestId("drop-pin-button"));
    button.click();
    expect(calls.dropPin).toHaveBeenCalledTimes(1);

    element.hasPin = true;
    await element.updateComplete;
    screen.getByTestId("drop-pin-button").click();
    expect(calls.dropPin).toHaveBeenCalledTimes(2);
  });

  it("offers to show the pin's card only while a pin is on the map, and holds no card or note", async () => {
    const { element, calls } = await mountPin(false);
    expect(screen.queryByTestId("show-pin-button")).toBeNull();

    element.hasPin = true;
    await element.updateComplete;
    const button = screen.getByRole("button", { name: "Show dropped pin" });
    expect(button).toBe(screen.getByTestId("show-pin-button"));
    button.click();

    expect(calls.showPin).toHaveBeenCalledOnce();
    expect(screen.queryByTestId("pin-card")).toBeNull();
    expect(screen.queryByTestId("pin-note")).toBeNull();
  });

  it("does nothing when a button is pressed before its callback is set", async () => {
    const element = document.createElement(tags.pin) as PinSectionElement;
    element.content = content;
    element.hasPin = true;
    await mountElement(element);

    expect(() => {
      screen.getByTestId("drop-pin-button").click();
      screen.getByTestId("show-pin-button").click();
    }).not.toThrow();
  });
});
