// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type DrawShape,
  FakeMessageCatalogue,
  type LatLng,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { shapeRows, shapesContent } from "./shapesContent";

const p = (lng: number, lat: number): LatLng => ({ lat, lng });

function shape(overrides: Partial<DrawShape> & Pick<DrawShape, "id">) {
  return {
    kind: "polygon",
    label: "Polygon 1",
    vertices: [p(2.35, 48.85), p(2.36, 48.85), p(2.35, 48.86)],
    done: true,
    ...overrides,
  } as DrawShape;
}

describe("shapesContent", () => {
  it("looks up every word by its key, and asks for the storage note with a link first", () => {
    const messages = new FakeMessageCatalogue();

    shapesContent(messages, { canCopyLink: true });

    expect(messages.calls.map((call) => call.key).sort()).toEqual(
      [
        "panels.shapes.title",
        "panels.shapes.empty",
        "panels.shapes.listLabel",
        "panels.shapes.deleteSelected",
        "panels.shapes.deleteAll",
        "panels.shapes.importHeading",
        "panels.shapes.axisOrderLabel",
        "panels.shapes.axisOrder.lng-lat",
        "panels.shapes.axisOrder.lat-lng",
        "panels.shapes.import",
        "panels.shapes.axisReread.lng-lat",
        "panels.shapes.axisReread.lat-lng",
        "panels.shapes.exportHeading",
        "panels.shapes.downloadGeoJson",
        "panels.shapes.downloadCsv",
        "panels.shapes.downloadWkt",
        "panels.shapes.copyLink",
        "panels.shapes.storageNote",
      ].sort(),
    );
  });

  it("puts each key's text where the element draws it", () => {
    const messages = new FakeMessageCatalogue({
      overrides: {
        "panels.shapes.title": "title",
        "panels.shapes.empty": "empty",
        "panels.shapes.listLabel": "list",
        "panels.shapes.deleteSelected": "delete",
        "panels.shapes.deleteAll": "clear",
        "panels.shapes.importHeading": "import heading",
        "panels.shapes.axisOrderLabel": "axis label",
        "panels.shapes.axisOrder.lng-lat": "lng first",
        "panels.shapes.axisOrder.lat-lng": "lat first",
        "panels.shapes.import": "import",
        "panels.shapes.axisReread.lng-lat": "reread lng",
        "panels.shapes.axisReread.lat-lng": "reread lat",
        "panels.shapes.exportHeading": "export heading",
        "panels.shapes.downloadGeoJson": "geojson",
        "panels.shapes.downloadCsv": "csv",
        "panels.shapes.downloadWkt": "wkt",
        "panels.shapes.copyLink": "link",
        "panels.shapes.storageNote": "note with link",
        "panels.shapes.storageNoteWithoutLink": "note without link",
      },
    });

    expect(shapesContent(messages, { canCopyLink: true })).toEqual({
      title: "title",
      empty: "empty",
      listLabel: "list",
      deleteSelected: "delete",
      deleteAll: "clear",
      importHeading: "import heading",
      axisOrderLabel: "axis label",
      axisOrders: { "lng-lat": "lng first", "lat-lng": "lat first" },
      import: "import",
      rereads: { "lng-lat": "reread lng", "lat-lng": "reread lat" },
      exportHeading: "export heading",
      downloadGeoJson: "geojson",
      downloadCsv: "csv",
      downloadWkt: "wkt",
      copyLink: "link",
      storageNote: "note with link",
    });
  });

  it("says the storage note that fits a host with no link to copy, and asks for no other", () => {
    const messages = new FakeMessageCatalogue({
      overrides: {
        "panels.shapes.storageNote": "note with link",
        "panels.shapes.storageNoteWithoutLink": "note without link",
      },
    });

    const content = shapesContent(messages, { canCopyLink: false });

    expect(content.storageNote).toBe("note without link");
    const keys = messages.calls.map((call) => call.key);
    expect(keys).toContain("panels.shapes.storageNoteWithoutLink");
    expect(keys).not.toContain("panels.shapes.storageNote");
  });
});

describe("shapeRows", () => {
  const messages = new FakeMessageCatalogue();

  it("is empty for no shapes", () => {
    expect(shapeRows([], null, "metric", messages)).toEqual([]);
  });

  it("gives a finished shape its label and measures, in the order drawn", () => {
    const rows = shapeRows(
      [
        shape({ id: "a" }),
        shape({
          id: "b",
          kind: "point",
          label: "Point 1",
          vertices: [p(1, 1)],
        }),
      ],
      null,
      "metric",
      messages,
    );

    expect(rows.map((row) => row.id)).toEqual(["a", "b"]);
    expect(rows[0]?.label).toBe("Polygon 1");
    expect(rows[0]?.secondary).toMatch(/ha|m²/);
    expect(rows[1]?.secondary).toBe("");
  });

  it("marks an unfinished shape as such, by the catalogue's key and its label", () => {
    const asked = new FakeMessageCatalogue();

    const rows = shapeRows(
      [shape({ id: "a", kind: "line", label: "Line 1", done: false })],
      null,
      "metric",
      asked,
    );

    expect(rows[0]?.label).toBe("Line 1, unfinished");
    expect(asked.calls).toContainEqual({
      key: "panels.shapes.unfinished",
      params: { label: "Line 1" },
    });
  });

  it("marks only the selected shape", () => {
    const rows = shapeRows(
      [shape({ id: "a" }), shape({ id: "b" })],
      "b",
      "metric",
      messages,
    );

    expect(rows.map((row) => row.selected)).toEqual([false, true]);
  });

  it("writes the measures in the units it is given", () => {
    const [metric] = shapeRows([shape({ id: "a" })], null, "metric", messages);
    const [imperial] = shapeRows(
      [shape({ id: "a" })],
      null,
      "imperial",
      messages,
    );

    expect(imperial?.secondary).not.toBe(metric?.secondary);
  });

  it("copes with many shapes", () => {
    const many = Array.from({ length: 500 }, (_, index) =>
      shape({ id: `s${index}`, label: `Polygon ${index}` }),
    );

    const rows = shapeRows(many, "s499", "metric", messages);

    expect(rows).toHaveLength(500);
    expect(rows.filter((row) => row.selected).map((row) => row.id)).toEqual([
      "s499",
    ]);
  });
});
