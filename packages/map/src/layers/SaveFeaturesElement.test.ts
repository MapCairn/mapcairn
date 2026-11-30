// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue } from "@mapcairn/core";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../elementTestUtils";
import { definePrivateElements } from "../lit/elements";
import { button } from "../ui/Button/Button.css";
import { visuallyHidden } from "../ui/VisuallyHidden/VisuallyHidden.css";
import { saveFeatures as saveFeaturesClass } from "./Layers.css";
import type { SaveFeaturesElement } from "./SaveFeaturesElement";
import { saveFeaturesContent } from "./saveFeaturesContent";

const tags = definePrivateElements();
const content = saveFeaturesContent(
  new FakeMessageCatalogue(),
  "Sample points",
);

interface SaveProperties {
  readonly outcome?: string | null;
  readonly save?: (type: "geojson" | "csv") => void;
}

async function mountSave(
  properties: SaveProperties = {},
): Promise<SaveFeaturesElement> {
  const element = document.createElement(
    tags.saveFeatures,
  ) as SaveFeaturesElement;
  element.layerId = "sample-points";
  element.content = content;
  element.outcome = properties.outcome ?? null;
  if (properties.save) {
    element.save = properties.save;
  }
  return mountElement(element);
}

const geojson = () => screen.getByTestId("layer-save-geojson-sample-points");
const csv = () => screen.getByTestId("layer-save-csv-sample-points");

describe("the private save features element", () => {
  afterEach(unmountElements);

  it("is a group named for the layer in a visually hidden legend, drawn in the light DOM", async () => {
    const element = await mountSave();

    const group = screen.getByRole("group", { name: content.group });
    expect(group).toBe(screen.getByTestId("layer-save-sample-points"));
    expect(group.tagName).toBe("FIELDSET");
    expect(group.className).toBe(saveFeaturesClass);
    expect(group.parentElement).toBe(element);
    expect(group.querySelector("legend")?.className).toBe(visuallyHidden);
    expect(element.shadowRoot).toBeNull();
    expect(element.hasAttribute("style")).toBe(false);
  });

  it("says what is saved and the most a file holds", async () => {
    await mountSave();

    expect(screen.getByText(content.note)).toBeInTheDocument();
  });

  it("draws the words it was given, and again when they change", async () => {
    const element = await mountSave();

    element.content = {
      group: "Stoor Monsterpunte",
      note: "Nota",
      geojson: "Stoor as GeoJSON",
      csv: "Stoor as CSV",
    };
    await element.updateComplete;

    expect(
      screen.getByRole("group", { name: "Stoor Monsterpunte" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Nota")).toBeInTheDocument();
    expect(geojson()).toHaveTextContent("Stoor as GeoJSON");
    expect(csv()).toHaveTextContent("Stoor as CSV");
  });

  it("draws the test ids from the layer's id", async () => {
    const element = await mountSave();

    element.layerId = "other";
    await element.updateComplete;

    expect(screen.getByTestId("layer-save-other")).toBeInTheDocument();
    expect(screen.getByTestId("layer-save-geojson-other")).toBeInTheDocument();
    expect(screen.getByTestId("layer-save-csv-other")).toBeInTheDocument();
    expect(screen.queryByTestId("layer-save-sample-points")).toBeNull();
  });

  describe("the buttons", () => {
    it("are two secondary buttons with an icon each", async () => {
      await mountSave();

      for (const target of [geojson(), csv()]) {
        expect(target.getAttribute("type")).toBe("button");
        expect(target.className).toBe(button({ variant: "secondary" }));
        expect(target.querySelector("svg")).not.toBeNull();
      }
      expect(geojson().querySelector("svg path")?.getAttribute("d")).not.toBe(
        csv().querySelector("svg path")?.getAttribute("d"),
      );
    });

    it("send the file type of the button that was pressed", async () => {
      const save = vi.fn();
      await mountSave({ save });

      geojson().click();
      csv().click();
      geojson().click();

      expect(save.mock.calls).toEqual([["geojson"], ["csv"], ["geojson"]]);
    });

    it("call the callback the parent has set last, and do nothing when there is none", async () => {
      const first = vi.fn();
      const second = vi.fn();
      const element = await mountSave();
      expect(() => csv().click()).not.toThrow();

      element.save = first;
      element.save = second;
      csv().click();

      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledExactlyOnceWith("csv");
    });
  });

  describe("the outcome", () => {
    it("is absent until the parent has one", async () => {
      await mountSave();

      expect(
        screen.queryByTestId("layer-save-status-sample-points"),
      ).toBeNull();
    });

    it("is written beside the buttons, with its test id, and goes when the parent clears it", async () => {
      const element = await mountSave({ outcome: "Saved 2 features." });

      expect(
        screen.getByTestId("layer-save-status-sample-points"),
      ).toHaveTextContent("Saved 2 features.");

      element.outcome = null;
      await element.updateComplete;

      expect(
        screen.queryByTestId("layer-save-status-sample-points"),
      ).toBeNull();
    });

    it("is not a live region of its own: the parent announces it", async () => {
      await mountSave({ outcome: "Saved 2 features." });

      const status = screen.getByTestId("layer-save-status-sample-points");
      expect(status.getAttribute("role")).toBeNull();
      expect(status.getAttribute("aria-live")).toBeNull();
    });
  });

  describe("scrolling the outcome into view", () => {
    function spyOnScroll(element: SaveFeaturesElement) {
      const scroll = vi.fn();
      const group = element.querySelector("fieldset") as HTMLFieldSetElement;
      group.scrollIntoView = scroll;
      return { scroll, group };
    }

    it("brings the group, not the host, into view when an outcome arrives", async () => {
      const element = await mountSave();
      const { scroll, group } = spyOnScroll(element);

      element.outcome = "Saved 2 features.";
      await element.updateComplete;

      expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: "nearest" });
      expect(scroll.mock.contexts[0]).toBe(group);
    });

    it("scrolls again when the outcome changes, and not when something else does", async () => {
      const element = await mountSave({ outcome: "One." });
      const { scroll } = spyOnScroll(element);

      element.content = { ...content, note: "Changed note" };
      await element.updateComplete;
      expect(scroll).not.toHaveBeenCalled();

      element.outcome = "Two.";
      await element.updateComplete;
      expect(scroll).toHaveBeenCalledOnce();
    });

    it("does not scroll when the outcome goes", async () => {
      const element = await mountSave({ outcome: "One." });
      const { scroll } = spyOnScroll(element);

      element.outcome = null;
      await element.updateComplete;

      expect(scroll).not.toHaveBeenCalled();
    });

    it("scrolls for an outcome it was first drawn with", async () => {
      const scroll = vi.fn();
      const original = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = scroll;
      try {
        await mountSave({ outcome: "One." });

        expect(scroll).toHaveBeenCalledOnce();
      } finally {
        Element.prototype.scrollIntoView = original;
      }
    });

    it("copes with an engine that has no scrollIntoView", async () => {
      const original = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = undefined as never;
      try {
        const element = await mountSave();

        element.outcome = "Saved.";

        await expect(element.updateComplete).resolves.toBe(true);
      } finally {
        Element.prototype.scrollIntoView = original;
      }
    });
  });
});
