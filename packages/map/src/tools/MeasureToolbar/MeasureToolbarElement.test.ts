// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import { mirroredInRtl } from "../../ui/Icon/Icon.css";
import { iconButton } from "../../ui/IconButton/IconButton.css";
import type { MeasureToolbarElement } from "./MeasureToolbarElement";
import { measureToolbarContent } from "./measureToolbarContent";
import type { MeasureMode } from "./useMeasure";

const tags = definePrivateElements();
const content = measureToolbarContent(
  new FakeMessageCatalogue(),
  "Measurement",
);

interface ToolbarProperties {
  readonly content?: typeof content;
  readonly mode?: MeasureMode;
  readonly readout?: string;
  readonly empty?: boolean;
  readonly direction?: "ltr" | "rtl";
  readonly setMode?: (mode: MeasureMode) => void;
  readonly addPoint?: () => void;
  readonly undo?: () => void;
  readonly clear?: () => void;
  readonly done?: () => void;
}

async function mountToolbar(
  properties: ToolbarProperties = {},
): Promise<MeasureToolbarElement> {
  const element = document.createElement(tags.measure) as MeasureToolbarElement;
  element.content = properties.content ?? content;
  element.mode = properties.mode ?? "distance";
  element.readout = properties.readout ?? "0 m";
  element.empty = properties.empty ?? true;
  element.direction = properties.direction ?? "ltr";
  element.setMode = properties.setMode;
  element.addPoint = properties.addPoint;
  element.undo = properties.undo;
  element.clear = properties.clear;
  element.done = properties.done;
  return mountElement(element);
}

const button = (name: string) => screen.getByRole("button", { name });

describe("the private measure toolbar element", () => {
  afterEach(unmountElements);

  it("is a landmark named by the content, with the toolbar inside it, drawn in the light DOM", async () => {
    const element = await mountToolbar();

    const region = screen.getByRole("region", { name: "Measurement" });
    expect(region.tagName).toBe("SECTION");
    expect(region.parentElement).toBe(element);
    expect(region.getAttribute("data-chrome")).toBe("measure-toolbar");
    const toolbar = screen.getByRole("toolbar", { name: "Measure" });
    expect(toolbar).toBe(screen.getByTestId("measure-toolbar"));
    expect(region).toContainElement(toolbar);
    expect(element.shadowRoot).toBeNull();
    expect(element.hasAttribute("style")).toBe(false);
  });

  it("has a Distance and Area switch named Measure, with the mode it was given chosen", async () => {
    await mountToolbar({ mode: "area" });

    const group = screen.getByRole("radiogroup", { name: "Measure" });
    expect(group.getAttribute("data-testid")).toBe("measure-mode");
    const radios = within(group).getAllByRole("radio");
    expect(radios.map((radio) => radio.textContent?.trim())).toEqual([
      "Distance",
      "Area",
    ]);
    expect(
      within(group)
        .getByRole("radio", { name: "Area" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    expect(
      within(group)
        .getByRole("radio", { name: "Distance" })
        .getAttribute("data-testid"),
    ).toBe("measure-mode-distance");
  });

  it("reports a mode a person picks and leaves the choice to its parent", async () => {
    const setMode = vi.fn();
    const element = await mountToolbar({ setMode });

    fireEvent.click(screen.getByRole("radio", { name: "Area" }));
    await element.updateComplete;

    expect(setMode).toHaveBeenCalledExactlyOnceWith("area");
    expect(
      screen
        .getByRole("radio", { name: "Distance" })
        .getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("draws the mode again when its parent changes it", async () => {
    const element = await mountToolbar({ mode: "distance" });

    element.mode = "area";
    await element.updateComplete;

    expect(
      screen.getByRole("radio", { name: "Area" }).getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("hands the switch the page's reading direction", async () => {
    await mountToolbar({ direction: "rtl" });

    expect(
      screen.getByRole("radiogroup", { name: "Measure" }).getAttribute("dir"),
    ).toBe("rtl");
  });

  it("shows the readout as plain text, led by a hidden Total, inside a bdi", async () => {
    const element = await mountToolbar({ readout: "1.25 km" });

    const readout = screen.getByTestId("measure-readout");
    expect(readout.textContent).toBe("1.25 km");
    expect(readout.querySelector("bdi")?.textContent).toBe("1.25 km");
    expect(readout.closest("p")?.textContent).toBe("Total 1.25 km");
    expect(readout.closest("[aria-live], [role=status], [role=alert]")).toBe(
      null,
    );

    element.readout = "69.1 mi";
    await element.updateComplete;
    expect(readout.textContent).toBe("69.1 mi");
  });

  it("has the four buttons and the hint, and says nothing aloud of its own", async () => {
    await mountToolbar();

    for (const name of [
      "Add point at map centre",
      "Undo last point",
      "Clear points",
      "Done",
    ]) {
      expect(button(name)).toBeTruthy();
    }
    expect(button("Add point at map centre").dataset.testid).toBe(
      "measure-add-point",
    );
    expect(button("Undo last point").dataset.testid).toBe("measure-undo");
    expect(button("Clear points").dataset.testid).toBe("measure-clear");
    expect(button("Done").dataset.testid).toBe("measure-done");
    expect(
      screen.getByText(
        "Tap the map to add points, or use Add point at map centre.",
      ),
    ).toBeTruthy();
    const toolbar = screen.getByTestId("measure-toolbar");
    expect(toolbar.querySelector("[aria-live]")).toBeNull();
    expect(toolbar.querySelector("[role=status], [role=alert]")).toBeNull();
  });

  it("binds no style: the only inline style is the one the switch sets on its own group", async () => {
    const element = await mountToolbar();

    const styled = [...element.querySelectorAll("[style]")].filter(
      (node) => node.getAttribute("role") !== "radiogroup",
    );
    expect(styled).toHaveLength(0);
  });

  it("moves focus to its first button once it has drawn", async () => {
    const element = await mountToolbar();

    const first = screen
      .getByRole("toolbar", { name: "Measure" })
      .querySelector("button");
    expect(first).not.toBeNull();
    expect(document.activeElement).toBe(first);
    expect(element.contains(document.activeElement)).toBe(true);
  });

  describe("when something else has focus", () => {
    const outsiders: HTMLElement[] = [];
    const outsider = () => {
      const other = document.createElement("button");
      document.body.append(other);
      outsiders.push(other);
      return other;
    };
    /** Lets every pending microtask run, so a focus move that was going to happen has. */
    const settled = () => new Promise((done) => setTimeout(done, 0));
    const connect = () => {
      const element = document.createElement(
        tags.measure,
      ) as MeasureToolbarElement;
      element.content = content;
      document.body.append(element);
      return element;
    };
    afterEach(() => {
      for (const other of outsiders.splice(0)) {
        other.remove();
      }
    });

    it("leaves it where it went between joining the page and drawing", async () => {
      const element = connect();
      const moved = outsider();
      moved.focus();

      await element.updateComplete;
      await settled();

      expect(document.activeElement).toBe(moved);
      element.remove();
    });

    it("leaves it on what a parent focused after the element joined, even before its first draw", async () => {
      const opener = outsider();
      const element = connect();
      opener.focus();
      element.flush();

      await element.updateComplete;
      await settled();

      expect(document.activeElement).toBe(opener);
      element.remove();
    });

    it("takes it when it was already somewhere else and nothing has moved it since", async () => {
      outsider().focus();
      const element = connect();

      await element.updateComplete;

      try {
        await vi.waitFor(() =>
          expect(element.contains(document.activeElement)).toBe(true),
        );
      } finally {
        element.remove();
      }
    });
  });

  it("does not take focus again when a property changes", async () => {
    const element = await mountToolbar();
    button("Done").focus();

    element.readout = "1 km";
    element.empty = false;
    await element.updateComplete;

    expect(document.activeElement).toBe(button("Done"));
  });

  it("calls addPoint from the add point button and done from Done", async () => {
    const addPoint = vi.fn();
    const done = vi.fn();
    await mountToolbar({ addPoint, done });

    fireEvent.click(button("Add point at map centre"));
    expect(addPoint).toHaveBeenCalledTimes(1);
    expect(done).not.toHaveBeenCalled();

    fireEvent.click(button("Done"));
    expect(done).toHaveBeenCalledTimes(1);
    expect(addPoint).toHaveBeenCalledTimes(1);
  });

  it("disables undo and clear with no points: they are named and focusable, and a click does nothing", async () => {
    const undo = vi.fn();
    const clear = vi.fn();
    await mountToolbar({ empty: true, undo, clear });

    for (const [name, callback] of [
      ["Undo last point", undo],
      ["Clear points", clear],
    ] as const) {
      const target = button(name);
      expect(target.getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(target);
      target.focus();
      expect(document.activeElement).toBe(target);
      expect(callback).not.toHaveBeenCalled();
    }
  });

  it("enables undo and clear with a point, and each calls its own callback", async () => {
    const undo = vi.fn();
    const clear = vi.fn();
    const element = await mountToolbar({ empty: true, undo, clear });

    element.empty = false;
    await element.updateComplete;

    expect(button("Undo last point").hasAttribute("aria-disabled")).toBe(false);
    expect(button("Clear points").hasAttribute("aria-disabled")).toBe(false);
    fireEvent.click(button("Undo last point"));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(clear).not.toHaveBeenCalled();
    fireEvent.click(button("Clear points"));
    expect(clear).toHaveBeenCalledTimes(1);
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it("never disables add point or Done", async () => {
    await mountToolbar({ empty: true });

    expect(
      button("Add point at map centre").hasAttribute("aria-disabled"),
    ).toBe(false);
    expect(button("Done").hasAttribute("aria-disabled")).toBe(false);
  });

  it("draws the three icon buttons at the control size", async () => {
    await mountToolbar();

    for (const name of [
      "Add point at map centre",
      "Undo last point",
      "Clear points",
    ]) {
      expect(button(name).className).toBe(
        iconButton({ size: "control", pressed: false }),
      );
    }
  });

  it("flips only the undo arrow in a right-to-left page", async () => {
    await mountToolbar();

    const flipped = (name: string) =>
      button(name).querySelector("svg")?.getAttribute("class") ?? "";
    expect(flipped("Undo last point")).toContain(mirroredInRtl);
    expect(flipped("Clear points")).not.toContain(mirroredInRtl);
    expect(flipped("Add point at map centre")).not.toContain(mirroredInRtl);
  });

  it("does nothing when a callback was never set", async () => {
    await mountToolbar({ empty: false });

    for (const name of [
      "Add point at map centre",
      "Undo last point",
      "Clear points",
      "Done",
    ]) {
      expect(() => fireEvent.click(button(name))).not.toThrow();
    }
    expect(() =>
      fireEvent.click(screen.getByRole("radio", { name: "Area" })),
    ).not.toThrow();
  });

  it("draws every word of new content", async () => {
    const element = await mountToolbar();
    const afrikaans = measureToolbarContent(
      new FakeMessageCatalogue({
        language: "af",
        overrides: {
          "tools.measure.undo": "Haal laaste punt terug",
          "tools.measure.area": "Oppervlakte",
        },
      }),
      "Meting",
    );

    element.content = afrikaans;
    await element.updateComplete;

    expect(screen.getByRole("region", { name: "Meting" })).toBeTruthy();
    expect(button("Haal laaste punt terug")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Oppervlakte" })).toBeTruthy();
  });

  it("keeps the same switch node across renders, so it keeps its focus", async () => {
    const element = await mountToolbar();
    const group = screen.getByRole("radiogroup", { name: "Measure" });
    const chosen = screen.getByRole("radio", { name: "Distance" });
    chosen.focus();

    element.readout = "2 km";
    element.empty = false;
    await element.updateComplete;

    expect(screen.getByRole("radiogroup", { name: "Measure" })).toBe(group);
    expect(document.activeElement).toBe(chosen);
  });
});
