// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { FakeMessageCatalog } from "../fakes/FakeMessageCatalog";
import type { ShapeStyle } from "./definition";
import {
  DEFAULT_AREA_WIDTH,
  DEFAULT_FILL_OPACITY,
  DEFAULT_LINE_WIDTH,
  evaluateShapeStyle,
  shapeClasses,
} from "./shapeStyle";

const catalog = new FakeMessageCatalog();

const categories: ShapeStyle = {
  kind: "shapes",
  geometry: "area",
  color: {
    kind: "category",
    field: "type",
    categories: [
      { value: "park", label: "Park", color: "bluish-green", pattern: "dots" },
      {
        value: "water",
        label: "Water",
        color: "sky-blue",
        pattern: "stripes",
        dash: "dashed",
        width: 3,
      },
    ],
    other: { label: "Other", color: "orange" },
  },
};

const steps: ShapeStyle = {
  kind: "shapes",
  geometry: "area",
  fillOpacity: 0.7,
  width: 2,
  color: {
    kind: "steps",
    field: "density",
    steps: [
      { min: 0, label: "Under 10", color: "ordinal-1" },
      { min: 10, label: "10 to 99", color: "ordinal-3", pattern: "dots" },
      { min: 100, label: "100 and above", color: "ordinal-5" },
    ],
  },
};

const intervals: ShapeStyle = {
  kind: "shapes",
  geometry: "area",
  color: {
    kind: "intervals",
    field: "density",
    min: 0,
    max: 300,
    ramp: ["ordinal-1", "ordinal-3", "ordinal-5"],
    unit: " per km²",
    patterns: ["solid", "dots", "crosshatch"],
  },
};

const lines: ShapeStyle = {
  kind: "shapes",
  geometry: "line",
  dash: "dotted",
  color: {
    kind: "fixed",
    color: "vermillion",
    label: "Route",
    width: 4,
  },
};

describe("evaluateShapeStyle", () => {
  it("picks a category's color, pattern, dash, width and words", () => {
    expect(evaluateShapeStyle(categories, { type: "water" }, catalog)).toEqual({
      color: "sky-blue",
      label: "Water",
      pattern: "stripes",
      dash: "dashed",
      width: 3,
      fillOpacity: DEFAULT_FILL_OPACITY,
    });
  });

  it("gives a category the style's defaults for what it leaves out", () => {
    expect(evaluateShapeStyle(categories, { type: "park" }, catalog)).toEqual({
      color: "bluish-green",
      label: "Park",
      pattern: "dots",
      dash: "solid",
      width: DEFAULT_AREA_WIDTH,
      fillOpacity: DEFAULT_FILL_OPACITY,
    });
  });

  it("uses the other class for a value no category names, or no value", () => {
    expect(
      evaluateShapeStyle(categories, { type: "road" }, catalog),
    ).toMatchObject({
      color: "orange",
      label: "Other",
      pattern: "solid",
    });
    expect(
      evaluateShapeStyle(categories, { type: null }, catalog),
    ).toMatchObject({
      label: "Other",
    });
  });

  it("picks the step at or below the value, and the first below every minimum", () => {
    expect(evaluateShapeStyle(steps, { density: 10 }, catalog)).toMatchObject({
      color: "ordinal-3",
      label: "10 to 99",
      pattern: "dots",
      width: 2,
      fillOpacity: 0.7,
    });
    expect(evaluateShapeStyle(steps, { density: 5000 }, catalog).label).toBe(
      "100 and above",
    );
    expect(evaluateShapeStyle(steps, { density: -4 }, catalog).label).toBe(
      "Under 10",
    );
    expect(evaluateShapeStyle(steps, { density: null }, catalog).label).toBe(
      "Under 10",
    );
    expect(evaluateShapeStyle(steps, { density: "12" }, catalog).label).toBe(
      "10 to 99",
    );
  });

  it("divides an interval style into equal classes", () => {
    expect(evaluateShapeStyle(intervals, { density: 0 }, catalog).label).toBe(
      "Up to 100 per km²",
    );
    expect(
      evaluateShapeStyle(intervals, { density: 99.9 }, catalog).label,
    ).toBe("Up to 100 per km²");
    expect(
      evaluateShapeStyle(intervals, { density: 100 }, catalog),
    ).toMatchObject({
      color: "ordinal-3",
      label: "100 to 200 per km²",
      pattern: "dots",
    });
    expect(
      evaluateShapeStyle(intervals, { density: 250 }, catalog),
    ).toMatchObject({
      color: "ordinal-5",
      label: "200 per km² and above",
      pattern: "crosshatch",
    });
  });

  it("writes interval words and numbers in the catalog's language", () => {
    const afrikaans = new FakeMessageCatalog({
      language: "af",
      overrides: {
        "layers.interval.upTo": "Tot {high}{unit}",
        "layers.interval.andAbove": "{low}{unit} en meer",
        "layers.interval.range": "{low} tot {high}{unit}",
      },
    });
    const labels = shapeClasses(intervals, afrikaans).map((look) => look.label);
    expect(labels[0]).toMatch(/^Tot /);
    expect(labels.at(-1)).toMatch(/ en meer$/);
    expect(afrikaans.calls.map((call) => call.key)).toContain(
      "layers.interval.range",
    );
  });

  it("translates an interval unit from a host-defined key", () => {
    const messages = new FakeMessageCatalog({
      layerTemplates: { "sample.density-unit": " per cell" },
    });
    const style: ShapeStyle = {
      ...intervals,
      color: {
        ...intervals.color,
        unit: { key: "sample.density-unit", text: " per km²" },
      },
    };

    expect(shapeClasses(style, messages).map((look) => look.label)).toEqual([
      "Up to 100 per cell",
      "100 to 200 per cell",
      "200 per cell and above",
    ]);
  });

  it("puts values outside an interval style's range in its first and last class", () => {
    expect(evaluateShapeStyle(intervals, { density: -50 }, catalog).color).toBe(
      "ordinal-1",
    );
    expect(
      evaluateShapeStyle(intervals, { density: 9999 }, catalog).color,
    ).toBe("ordinal-5");
  });

  it("reads a fixed style, with a line's own default width", () => {
    expect(evaluateShapeStyle(lines, {}, catalog)).toEqual({
      color: "vermillion",
      label: "Route",
      pattern: "solid",
      dash: "dotted",
      width: 4,
      fillOpacity: DEFAULT_FILL_OPACITY,
    });
    expect(
      evaluateShapeStyle(
        { ...lines, color: { kind: "fixed", color: "blue", label: "L" } },
        {},
        catalog,
      ).width,
    ).toBe(DEFAULT_LINE_WIDTH);
  });
});

describe("shapeClasses", () => {
  it("lists categories in order, then the other class", () => {
    expect(shapeClasses(categories, catalog).map((item) => item.label)).toEqual(
      ["Park", "Water", "Other"],
    );
  });

  it("lists steps in order", () => {
    expect(shapeClasses(steps, catalog).map((item) => item.color)).toEqual([
      "ordinal-1",
      "ordinal-3",
      "ordinal-5",
    ]);
  });

  it("lists interval classes with their words, in order", () => {
    expect(shapeClasses(intervals, catalog)).toEqual([
      {
        color: "ordinal-1",
        label: "Up to 100 per km²",
        pattern: "solid",
        dash: "solid",
        width: DEFAULT_AREA_WIDTH,
        fillOpacity: DEFAULT_FILL_OPACITY,
      },
      {
        color: "ordinal-3",
        label: "100 to 200 per km²",
        pattern: "dots",
        dash: "solid",
        width: DEFAULT_AREA_WIDTH,
        fillOpacity: DEFAULT_FILL_OPACITY,
      },
      {
        color: "ordinal-5",
        label: "200 per km² and above",
        pattern: "crosshatch",
        dash: "solid",
        width: DEFAULT_AREA_WIDTH,
        fillOpacity: DEFAULT_FILL_OPACITY,
      },
    ]);
  });

  it("writes interval figures in the numbering system the catalog asks for", () => {
    const labels = (numberingSystem?: string) =>
      shapeClasses(
        intervals,
        new FakeMessageCatalog({ language: "fa", numberingSystem }),
      ).map((item) => item.label);
    expect(labels().join(" ")).toMatch(/[\u06F0-\u06F9]/u);
    expect(labels("latn").join(" ")).not.toMatch(/[\u06F0-\u06F9]/u);
    expect(labels("latn")[1]).toContain("100");
  });

  it("applies interval dashes and widths per class", () => {
    const styled: ShapeStyle = {
      ...intervals,
      color: {
        kind: "intervals",
        field: "density",
        min: 0,
        max: 20,
        ramp: ["ordinal-1", "ordinal-5"],
        dashes: ["solid", "dashed"],
        widths: [1, 5],
      },
    };
    expect(
      shapeClasses(styled, catalog).map(({ dash, width }) => ({
        dash,
        width,
      })),
    ).toEqual([
      { dash: "solid", width: 1 },
      { dash: "dashed", width: 5 },
    ]);
  });

  it("lists a fixed style as one class", () => {
    expect(shapeClasses(lines, catalog)).toHaveLength(1);
  });

  it("rounds interval bounds for the legend without noise", () => {
    const thirds: ShapeStyle = {
      ...intervals,
      color: {
        kind: "intervals",
        field: "v",
        min: 0,
        max: 1,
        ramp: ["ordinal-1", "ordinal-3", "ordinal-5"],
      },
    };
    expect(shapeClasses(thirds, catalog).map((item) => item.label)).toEqual([
      "Up to 0.33",
      "0.33 to 0.67",
      "0.67 and above",
    ]);
  });
});
