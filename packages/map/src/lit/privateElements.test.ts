// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../elementTestUtils";
import type { SettingsSectionElement } from "../panels/SettingsSection/SettingsSectionElement";
import type { SegmentedControlElement } from "../ui/SegmentedControl/SegmentedControlElement";
import { definePrivateElements } from "./elements";

const options = [
  { value: "metric", label: "Metric" },
  { value: "imperial", label: "Imperial" },
] as const;

const tags = definePrivateElements();

async function mountUnits(): Promise<SegmentedControlElement> {
  const element = document.createElement(
    tags.segmented,
  ) as SegmentedControlElement;
  element.label = "Units";
  element.options = options;
  element.value = "metric";
  return mountElement(element);
}

const radio = (name: string) => screen.getByRole("radio", { name });

describe("the private segmented control element", () => {
  afterEach(unmountElements);

  it("is a radio group with its own name, drawn in the light DOM", async () => {
    const element = await mountUnits();

    const group = screen.getByRole("radiogroup", { name: "Units" });
    expect(group).toBe(element);
    expect(element.shadowRoot).toBeNull();
    expect(within(group).getAllByRole("radio")).toHaveLength(2);
    expect(radio("Metric").getAttribute("aria-checked")).toBe("true");
    expect(radio("Metric").querySelector("svg path")).not.toBeNull();
  });

  it("moves focus on an arrow key and chooses on a click, which Space and Enter send", async () => {
    const element = await mountUnits();
    const choose = vi.fn();
    element.choose = choose;
    element.focus();
    expect(document.activeElement).toBe(radio("Metric"));

    radio("Metric").dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    expect(document.activeElement).toBe(radio("Imperial"));
    expect(choose).not.toHaveBeenCalled();

    radio("Imperial").click();
    expect(choose).toHaveBeenCalledExactlyOnceWith("imperial");
  });

  it("renders again when a property is set after construction", async () => {
    const element = await mountUnits();

    element.value = "imperial";
    element.label = "Eenhede";
    await element.updateComplete;

    expect(radio("Imperial").getAttribute("aria-checked")).toBe("true");
    expect(radio("Metric").querySelector("svg")).toBeNull();
    expect(element.getAttribute("aria-label")).toBe("Eenhede");
  });

  it("renders at once when flushed, so a parent's effect finds its buttons", async () => {
    const element = await mountUnits();

    element.options = [...options, { value: "nautical", label: "Nautical" }];
    element.flush();

    expect(element.querySelectorAll("button")).toHaveLength(3);
  });

  it("draws once when flushed before it is added to the page", async () => {
    const element = document.createElement(
      tags.segmented,
    ) as SegmentedControlElement;
    element.label = "Units";
    element.options = options;
    element.value = "metric";

    element.flush();
    expect(element.querySelectorAll("button")).toHaveLength(2);

    await mountElement(element);
    expect(element.querySelectorAll("button")).toHaveLength(2);
    expect(element.getAttribute("role")).toBe("radiogroup");
  });

  it("is defined once however often it is asked", () => {
    expect(definePrivateElements()).toEqual(tags);
  });
});

describe("two copies of the package on one page", () => {
  afterEach(unmountElements);

  it("define their elements under different names, each with its own class", async () => {
    vi.resetModules();
    const second = (await import("./elements")).definePrivateElements();

    expect(second.segmented).not.toBe(tags.segmented);
    expect(second.help).not.toBe(tags.help);
    expect(second.directionsResult).not.toBe(tags.directionsResult);
    expect(second.directionsStops).not.toBe(tags.directionsStops);
    expect(second.pin).not.toBe(tags.pin);
    expect(second.overlays).not.toBe(tags.overlays);
    expect(second.placeSearch).not.toBe(tags.placeSearch);
    expect(second.export).not.toBe(tags.export);
    expect(second.featureCard).not.toBe(tags.featureCard);
    expect(second.featureChoices).not.toBe(tags.featureChoices);
    expect(second.basemap).not.toBe(tags.basemap);
    expect(second.catalogueStatus).not.toBe(tags.catalogueStatus);
    expect(second.turnOffRow).not.toBe(tags.turnOffRow);
    expect(second.dateTime).not.toBe(tags.dateTime);
    expect(second.saveFeatures).not.toBe(tags.saveFeatures);
    expect(second.layerItem).not.toBe(tags.layerItem);
    expect(second.layerOrder).not.toBe(tags.layerOrder);
    expect(second.chrome).not.toBe(tags.chrome);
    const first = customElements.get(tags.segmented);
    const other = customElements.get(second.segmented);
    expect(first).toBeDefined();
    expect(other).toBeDefined();
    expect(other).not.toBe(first);
    expect(document.createElement(tags.segmented).constructor).toBe(first);
    expect(document.createElement(second.segmented).constructor).toBe(other);
  });

  it("have a Settings section draw the controls of its own copy, never the other's", async () => {
    vi.resetModules();
    const second = (await import("./elements")).definePrivateElements();
    expect(second.settings).not.toBe(tags.settings);
    expect(second.switch).not.toBe(tags.switch);

    const draw = (name: string) =>
      mountElement(document.createElement(name) as SettingsSectionElement);
    const first = await draw(tags.settings);
    const other = await draw(second.settings);

    expect(first.querySelectorAll(tags.segmented)).toHaveLength(2);
    expect(first.querySelectorAll(second.segmented)).toHaveLength(0);
    expect(first.querySelectorAll(tags.switch)).toHaveLength(1);
    expect(other.querySelectorAll(second.segmented)).toHaveLength(2);
    expect(other.querySelectorAll(tags.segmented)).toHaveLength(0);
    expect(other.querySelectorAll(second.switch)).toHaveLength(1);
  });
});
