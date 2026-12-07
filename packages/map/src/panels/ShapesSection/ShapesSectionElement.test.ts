// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeMessageCatalogue, type WktAxisOrder } from "@mapcairn/core";
import { screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import { button } from "../../ui/Button/Button.css";
import { listRow } from "../../ui/ListRow/ListRow.css";
import { nativeSelectProblems } from "../../ui/NativeInput/nativeSelectProblems";
import type { ShapesSectionElement } from "./ShapesSectionElement";
import {
  type ShapeRow,
  type ShapesFeedback,
  shapesContent,
} from "./shapesContent";

const tags = definePrivateElements();
const content = shapesContent(new FakeMessageCatalogue(), {
  canCopyLink: true,
});

const POLYGON: ShapeRow = {
  id: "a",
  label: "Polygon 1",
  secondary: "1.2 ha",
  selected: false,
};
const LINE: ShapeRow = {
  id: "b",
  label: "Line 1, unfinished",
  secondary: "",
  selected: false,
};

interface Properties {
  readonly headingLevel?: 2 | 3 | 4 | 5 | 6;
  readonly rows?: readonly ShapeRow[];
  readonly hasSelection?: boolean;
  readonly canImport?: boolean;
  readonly canCopyLink?: boolean;
  readonly axisOrder?: WktAxisOrder;
  readonly feedback?: ShapesFeedback | null;
  readonly importFeedback?: ShapesFeedback | null;
  readonly rereadAs?: WktAxisOrder | undefined;
}

let made = 0;

async function mountShapes(
  properties: Properties = {},
): Promise<ShapesSectionElement> {
  made += 1;
  const element = document.createElement(tags.shapes) as ShapesSectionElement;
  element.headingId = `shapes-heading-${made}`;
  element.headingLevel = properties.headingLevel ?? 3;
  element.content = content;
  element.rows = properties.rows ?? [];
  element.hasSelection = properties.hasSelection ?? false;
  element.canImport = properties.canImport ?? true;
  element.canCopyLink = properties.canCopyLink ?? true;
  element.axisOrder = properties.axisOrder ?? "lng-lat";
  element.feedback = properties.feedback ?? null;
  element.importFeedback = properties.importFeedback ?? null;
  element.rereadAs = properties.rereadAs;
  return mountElement(element);
}

/** Sets properties on a mounted element and waits for it to draw. */
async function change(
  element: ShapesSectionElement,
  properties: Partial<
    Pick<
      ShapesSectionElement,
      | "rows"
      | "hasSelection"
      | "canImport"
      | "canCopyLink"
      | "axisOrder"
      | "feedback"
      | "importFeedback"
      | "rereadAs"
      | "content"
      | "headingLevel"
    >
  >,
): Promise<void> {
  Object.assign(element, properties);
  await element.updateComplete;
}

const byTestId = (id: string) => screen.getByTestId(id);
const maybe = (id: string) => screen.queryByTestId(id);
const isDisabled = (id: string) =>
  byTestId(id).getAttribute("aria-disabled") === "true";

describe("the private shapes element", () => {
  afterEach(unmountElements);

  describe("the section", () => {
    it("is a region named Shapes, drawn in the light DOM, with its test id on the section", async () => {
      const element = await mountShapes();

      const region = screen.getByRole("region", { name: "Shapes" });
      expect(region).toBe(byTestId("sheet-section-shapes"));
      expect(region.parentElement).toBe(element);
      expect(element.shadowRoot).toBeNull();
      expect(element.hasAttribute("style")).toBe(false);
    });

    it("names the region by a heading that script can focus, and has none before it draws", async () => {
      const element = await mountShapes();

      const heading = screen.getByRole("heading", { name: "Shapes", level: 3 });
      expect(heading.getAttribute("tabindex")).toBe("-1");
      expect(element.heading).toBe(heading);
      const undrawn = document.createElement(
        tags.shapes,
      ) as ShapesSectionElement;
      expect(undrawn.heading).toBeNull();
    });

    it("puts its subheadings one level below the section, and follows a change of level", async () => {
      const element = await mountShapes({ headingLevel: 4 });

      expect(
        screen.getByRole("heading", { name: "Import", level: 5 }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Export", level: 5 }),
      ).toBeInTheDocument();

      await change(element, { headingLevel: 3 });

      expect(screen.getByRole("heading", { name: "Shapes", level: 3 })).toBe(
        element.heading,
      );
      expect(
        screen.getByRole("heading", { name: "Export", level: 4 }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("heading", { level: 5 })).toBeNull();
    });

    it("draws the words it was given", async () => {
      const element = await mountShapes();

      await change(element, {
        content: {
          ...content,
          title: "Vorms",
          exportHeading: "Voer uit",
          storageNote: "Niks word gestoor nie.",
        },
      });

      expect(screen.getByRole("region", { name: "Vorms" })).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Voer uit" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Niks word gestoor nie.")).toBeInTheDocument();
    });
  });

  describe("the list", () => {
    it("says nothing is drawn, with no list, while there are no rows", async () => {
      await mountShapes();

      expect(byTestId("shapes-empty")).toHaveTextContent("Nothing drawn yet");
      expect(maybe("shapes-list")).toBeNull();
      expect(screen.queryByRole("list")).toBeNull();
    });

    it("is a named list whose items are its direct children, one for each row", async () => {
      await mountShapes({ rows: [POLYGON, LINE] });

      const list = screen.getByRole("list", { name: "Drawn shapes" });
      expect(list).toBe(byTestId("shapes-list"));
      expect(maybe("shapes-empty")).toBeNull();
      const items = within(list).getAllByRole("listitem");
      expect(items).toHaveLength(2);
      for (const item of items) {
        expect(item.parentElement).toBe(list);
        expect(item.className).toBe(listRow);
      }
      expect(screen.getAllByTestId("shapes-row")).toEqual(items);
    });

    it("shows each shape's name and measures, and no measures line for none", async () => {
      await mountShapes({ rows: [POLYGON, LINE] });

      const [first, second] = screen.getAllByTestId("shapes-row");
      expect(first?.textContent).toBe("Polygon 11.2 ha");
      expect(second?.textContent).toBe("Line 1, unfinished");
      expect(first?.firstChild?.nodeName).toBe("BUTTON");
    });

    it("marks only the selected row", async () => {
      await mountShapes({ rows: [POLYGON, { ...LINE, selected: true }] });

      const [first, second] = screen
        .getAllByTestId("shapes-row")
        .map((item) => within(item).getByRole("button"));
      expect(first?.hasAttribute("aria-current")).toBe(false);
      expect(second?.getAttribute("aria-current")).toBe("true");
    });

    it("tells the parent which shape a press selected, for each press", async () => {
      const element = await mountShapes({ rows: [POLYGON, LINE] });
      const select = vi.fn();
      element.select = select;

      const [first, second] = screen
        .getAllByTestId("shapes-row")
        .map((item) => within(item).getByRole("button"));
      second?.click();
      first?.click();
      first?.click();

      expect(select.mock.calls).toEqual([["b"], ["a"], ["a"]]);
    });

    it("does nothing on a press until the parent has set a callback", async () => {
      await mountShapes({ rows: [POLYGON] });

      expect(() =>
        within(byTestId("shapes-row")).getByRole("button").click(),
      ).not.toThrow();
    });

    it("keeps a row's own element as others come and go, so focus stays on the shape", async () => {
      const element = await mountShapes({ rows: [POLYGON, LINE] });
      const second = within(
        screen.getAllByTestId("shapes-row")[1] as HTMLElement,
      ).getByRole("button");
      second.focus();

      await change(element, { rows: [LINE] });

      const only = within(byTestId("shapes-row")).getByRole("button");
      expect(only).toBe(second);
      expect(document.activeElement).toBe(second);
    });

    it("goes back to the empty text when the last shape goes, and comes back when one is added", async () => {
      const element = await mountShapes({ rows: [POLYGON] });

      await change(element, { rows: [] });
      expect(byTestId("shapes-empty")).toBeInTheDocument();
      expect(maybe("shapes-list")).toBeNull();

      await change(element, { rows: [POLYGON] });
      expect(maybe("shapes-empty")).toBeNull();
      expect(byTestId("shapes-list")).toBeInTheDocument();
    });

    it("draws many rows", async () => {
      const many = Array.from({ length: 300 }, (_, index) => ({
        ...POLYGON,
        id: `s${index}`,
        label: `Polygon ${index}`,
      }));

      await mountShapes({ rows: many });

      expect(screen.getAllByTestId("shapes-row")).toHaveLength(300);
    });
  });

  describe("the delete buttons", () => {
    it("are secondary buttons with an icon and their test ids", async () => {
      await mountShapes({ rows: [POLYGON], hasSelection: true });

      for (const id of ["shapes-delete", "shapes-clear"]) {
        const target = byTestId(id);
        expect(target.getAttribute("type")).toBe("button");
        expect(target.className).toBe(button({ variant: "secondary" }));
        expect(target.querySelector("svg")).not.toBeNull();
      }
      expect(byTestId("shapes-delete")).toHaveTextContent("Delete selected");
      expect(byTestId("shapes-clear")).toHaveTextContent("Delete all");
    });

    it("do nothing and say they are disabled while there is nothing to delete, yet stay focusable", async () => {
      const element = await mountShapes();
      const deleteSelected = vi.fn();
      const clear = vi.fn();
      element.deleteSelected = deleteSelected;
      element.clear = clear;

      byTestId("shapes-delete").click();
      byTestId("shapes-clear").click();
      byTestId("shapes-delete").focus();

      expect(deleteSelected).not.toHaveBeenCalled();
      expect(clear).not.toHaveBeenCalled();
      expect(isDisabled("shapes-delete")).toBe(true);
      expect(isDisabled("shapes-clear")).toBe(true);
      expect(document.activeElement).toBe(byTestId("shapes-delete"));
    });

    it("delete the selection only when a shape is selected, and Delete all only when there are shapes", async () => {
      const element = await mountShapes({ rows: [POLYGON] });
      const deleteSelected = vi.fn();
      const clear = vi.fn();
      element.deleteSelected = deleteSelected;
      element.clear = clear;

      expect(isDisabled("shapes-delete")).toBe(true);
      expect(isDisabled("shapes-clear")).toBe(false);
      byTestId("shapes-delete").click();
      byTestId("shapes-clear").click();
      expect(deleteSelected).not.toHaveBeenCalled();
      expect(clear).toHaveBeenCalledOnce();

      await change(element, { hasSelection: true });
      expect(isDisabled("shapes-delete")).toBe(false);
      byTestId("shapes-delete").click();
      expect(deleteSelected).toHaveBeenCalledOnce();
    });

    it("keep focus on the button that was pressed when the shapes go", async () => {
      const element = await mountShapes({
        rows: [POLYGON],
        hasSelection: true,
      });
      const target = byTestId("shapes-delete");
      target.focus();
      element.deleteSelected = () => {
        void change(element, { rows: [], hasSelection: false });
      };

      target.click();
      await element.updateComplete;

      expect(byTestId("shapes-delete")).toBe(target);
      expect(document.activeElement).toBe(target);
      expect(isDisabled("shapes-delete")).toBe(true);
    });

    it("call the callback the parent has set last", async () => {
      const element = await mountShapes({
        rows: [POLYGON],
        hasSelection: true,
      });
      const first = vi.fn();
      const second = vi.fn();
      element.clear = first;
      element.clear = second;

      byTestId("shapes-clear").click();

      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledOnce();
    });
  });

  describe("the import part", () => {
    it("is left out when the host cannot open files", async () => {
      await mountShapes({ canImport: false });

      expect(screen.queryByRole("heading", { name: "Import" })).toBeNull();
      expect(maybe("shapes-axis-order")).toBeNull();
      expect(maybe("shapes-import")).toBeNull();
      expect(byTestId("shapes-export-csv")).toBeInTheDocument();
    });

    it("offers the WKT coordinate order, longitude first until told otherwise", async () => {
      await mountShapes();

      const order = screen.getByRole("combobox", {
        name: "WKT coordinate order",
      });
      expect(order).toBe(byTestId("shapes-axis-order"));
      expect(nativeSelectProblems(order as HTMLSelectElement)).toEqual([]);
      expect(order).toHaveValue("lng-lat");
      expect(
        within(order)
          .getAllByRole("option")
          .map((option) => option.textContent),
      ).toEqual(["Longitude, latitude (default)", "Latitude, longitude"]);
    });

    it("shows the order the parent holds, and follows it as it changes", async () => {
      const element = await mountShapes({ axisOrder: "lat-lng" });
      expect(byTestId("shapes-axis-order")).toHaveValue("lat-lng");

      await change(element, { axisOrder: "lng-lat" });

      expect(byTestId("shapes-axis-order")).toHaveValue("lng-lat");
    });

    it("tells the parent the order a person chose", async () => {
      const element = await mountShapes();
      const setAxisOrder = vi.fn();
      element.setAxisOrder = setAxisOrder;
      const order = byTestId("shapes-axis-order") as HTMLSelectElement;

      order.value = "lat-lng";
      order.dispatchEvent(new Event("change", { bubbles: true }));

      expect(setAxisOrder).toHaveBeenCalledExactlyOnceWith("lat-lng");
    });

    it("shows the parent's order again when the parent keeps the old one, as a native control stays controlled", async () => {
      const element = await mountShapes();
      element.setAxisOrder = vi.fn();
      const order = byTestId("shapes-axis-order") as HTMLSelectElement;

      order.value = "lat-lng";
      order.dispatchEvent(new Event("change", { bubbles: true }));
      await element.updateComplete;

      expect(order.value).toBe("lng-lat");
    });

    it("does nothing on a change until the parent has set a callback", async () => {
      await mountShapes();
      const order = byTestId("shapes-axis-order") as HTMLSelectElement;

      order.value = "lat-lng";

      expect(() =>
        order.dispatchEvent(new Event("change", { bubbles: true })),
      ).not.toThrow();
    });

    it("asks the parent to import from the Import button, for each press", async () => {
      const element = await mountShapes();
      const importFile = vi.fn();
      element.importFile = importFile;

      byTestId("shapes-import").click();
      byTestId("shapes-import").click();

      expect(importFile).toHaveBeenCalledTimes(2);
      expect(byTestId("shapes-import")).toHaveTextContent(
        "Import GeoJSON, GPX, KML, CSV or WKT",
      );
      expect(byTestId("shapes-import").querySelector("svg")).not.toBeNull();
    });

    it("says what an import did, in words with an icon, and goes when there is none", async () => {
      const element = await mountShapes({
        importFeedback: { kind: "success", text: "2 shapes imported." },
      });

      const note = byTestId("shapes-import-feedback");
      expect(note).toHaveTextContent("2 shapes imported.");
      expect(note.querySelector("svg")).not.toBeNull();

      await change(element, { importFeedback: null });
      expect(maybe("shapes-import-feedback")).toBeNull();
    });

    it("draws a different icon for an error than for a success", async () => {
      const element = await mountShapes({
        importFeedback: { kind: "success", text: "Done." },
      });
      const path = () =>
        byTestId("shapes-import-feedback")
          .querySelector("path")
          ?.getAttribute("d");
      const success = path();

      await change(element, {
        importFeedback: { kind: "error", text: "Not a file." },
      });

      expect(path()).not.toBe(success);
      expect(byTestId("shapes-import-feedback")).toHaveTextContent(
        "Not a file.",
      );
    });

    it("offers to read the file the other way only when told which, in the words for that order", async () => {
      const element = await mountShapes();
      expect(maybe("shapes-import-reread")).toBeNull();

      await change(element, { rereadAs: "lat-lng" });
      expect(byTestId("shapes-import-reread")).toHaveTextContent(
        "Read as latitude, longitude",
      );

      await change(element, { rereadAs: "lng-lat" });
      expect(byTestId("shapes-import-reread")).toHaveTextContent(
        "Read as longitude, latitude",
      );

      await change(element, { rereadAs: undefined });
      expect(maybe("shapes-import-reread")).toBeNull();
    });

    it("moves focus to the order select before it asks for the re-read, so the button going does not lose it", async () => {
      const element = await mountShapes({ rereadAs: "lat-lng" });
      const seen: { order: WktAxisOrder; focused: Element | null }[] = [];
      element.reread = (order) => {
        seen.push({ order, focused: document.activeElement });
        void change(element, { rereadAs: undefined });
      };
      const target = byTestId("shapes-import-reread");
      target.focus();

      target.click();
      await element.updateComplete;

      expect(seen).toEqual([
        { order: "lat-lng", focused: byTestId("shapes-axis-order") },
      ]);
      expect(maybe("shapes-import-reread")).toBeNull();
      expect(document.activeElement).toBe(byTestId("shapes-axis-order"));
    });

    it("does nothing on a re-read press until the parent has set a callback, and still focuses the select", async () => {
      await mountShapes({ rereadAs: "lat-lng" });

      expect(() => byTestId("shapes-import-reread").click()).not.toThrow();
      expect(document.activeElement).toBe(byTestId("shapes-axis-order"));
    });
  });

  describe("the export part", () => {
    it("has a button for each format, each telling the parent", async () => {
      const element = await mountShapes();
      const exportGeoJson = vi.fn();
      const exportCsv = vi.fn();
      const exportWkt = vi.fn();
      element.exportGeoJson = exportGeoJson;
      element.exportCsv = exportCsv;
      element.exportWkt = exportWkt;

      byTestId("shapes-export-geojson").click();
      expect(
        [exportGeoJson, exportCsv, exportWkt].map((f) => f.mock.calls.length),
      ).toEqual([1, 0, 0]);
      byTestId("shapes-export-csv").click();
      byTestId("shapes-export-wkt").click();

      expect(exportCsv).toHaveBeenCalledOnce();
      expect(exportWkt).toHaveBeenCalledOnce();
      expect(byTestId("shapes-export-geojson")).toHaveTextContent(
        "Download GeoJSON",
      );
      expect(byTestId("shapes-export-csv")).toHaveTextContent("Download CSV");
      expect(byTestId("shapes-export-wkt")).toHaveTextContent("Download WKT");
      for (const id of [
        "shapes-export-geojson",
        "shapes-export-csv",
        "shapes-export-wkt",
      ]) {
        expect(byTestId(id).querySelector("svg")).not.toBeNull();
        expect(isDisabled(id)).toBe(false);
      }
    });

    it("does nothing on a press until the parent has set callbacks", async () => {
      await mountShapes();

      for (const id of [
        "shapes-export-geojson",
        "shapes-export-csv",
        "shapes-export-wkt",
        "shapes-copy-link",
        "shapes-import",
        "shapes-delete",
        "shapes-clear",
      ]) {
        expect(() => byTestId(id).click()).not.toThrow();
      }
    });

    it("copies a link only when the host can", async () => {
      const element = await mountShapes({ canCopyLink: false });
      expect(maybe("shapes-copy-link")).toBeNull();

      await change(element, { canCopyLink: true });
      const copyLink = vi.fn();
      element.copyLink = copyLink;
      byTestId("shapes-copy-link").click();

      expect(copyLink).toHaveBeenCalledOnce();
      expect(byTestId("shapes-copy-link")).toHaveTextContent("Copy link");
    });

    it("says what an export did, and goes when there is none", async () => {
      const element = await mountShapes({
        feedback: { kind: "error", text: "could not be saved" },
      });

      const note = byTestId("shapes-feedback");
      expect(note).toHaveTextContent("could not be saved");
      expect(note.querySelector("svg")).not.toBeNull();

      await change(element, { feedback: null });
      expect(maybe("shapes-feedback")).toBeNull();
    });

    it("keeps an export's outcome apart from an import's", async () => {
      await mountShapes({
        feedback: { kind: "success", text: "Saved." },
        importFeedback: { kind: "success", text: "Imported." },
      });

      expect(byTestId("shapes-feedback")).toHaveTextContent("Saved.");
      expect(byTestId("shapes-import-feedback")).toHaveTextContent("Imported.");
    });

    it("says what is stored, in the words the parent gave, even with no shapes", async () => {
      await mountShapes();

      expect(byTestId("sheet-section-shapes")).toHaveTextContent(
        content.storageNote,
      );
    });
  });
});
