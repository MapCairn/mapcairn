// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { FakeMessageCatalog } from "../fakes/FakeMessageCatalog";
import {
  SAMPLE_ALERT_LAYER,
  SAMPLE_AREA_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_LINE_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_VECTOR_LAYER,
} from "../fakes/layerFixtures";
import type { PointStyle } from "./definition";
import { DEFAULT_MARKER_RADIUS, evaluatePointStyle, legendFor } from "./style";

const catalog = new FakeMessageCatalog();

describe("evaluatePointStyle", () => {
  const steps = SAMPLE_FEED_LAYER.style;

  it("picks the step and size stop at or below the value", () => {
    expect(evaluatePointStyle(steps, { value: 4 })).toEqual({
      color: "ordinal-3",
      radius: 7,
      shape: "circle",
      label: "3 to 5",
    });
    expect(evaluatePointStyle(steps, { value: 6.1 }).color).toBe("ordinal-5");
  });

  it("uses the first step and stop below every minimum, or with no value", () => {
    expect(evaluatePointStyle(steps, { value: -1 })).toMatchObject({
      color: "ordinal-1",
      radius: 4,
    });
    expect(evaluatePointStyle(steps, { value: null })).toMatchObject({
      color: "ordinal-1",
      radius: 4,
    });
  });

  it("reads numbers written as text", () => {
    expect(evaluatePointStyle(steps, { value: "5.5" }).color).toBe("ordinal-5");
  });

  it("picks a category's color, shape and label", () => {
    expect(
      evaluatePointStyle(SAMPLE_ALERT_LAYER.style, { level: "Orange" }),
    ).toEqual({
      color: "orange",
      radius: DEFAULT_MARKER_RADIUS,
      shape: "square",
      label: "Orange alert",
    });
  });

  it("uses the other color, and the style's shape, for an unnamed category", () => {
    expect(
      evaluatePointStyle(SAMPLE_ALERT_LAYER.style, { level: "Purple" }),
    ).toEqual({
      color: "sky-blue",
      radius: DEFAULT_MARKER_RADIUS,
      shape: "circle",
      label: "Other",
    });
  });

  it("draws a fixed color with the style's shape", () => {
    const style: PointStyle = {
      color: { kind: "fixed", color: "blue", label: "Event" },
      shape: "diamond",
    };
    expect(evaluatePointStyle(style, {})).toEqual({
      color: "blue",
      radius: DEFAULT_MARKER_RADIUS,
      shape: "diamond",
      label: "Event",
    });
  });
});

describe("legendFor", () => {
  it("lists steps with words and the size each stop draws", () => {
    expect(legendFor(SAMPLE_FEED_LAYER, catalog)).toEqual({
      entries: [
        { label: "Below 3", color: "ordinal-1", shape: "circle", radius: 4 },
        { label: "3 to 5", color: "ordinal-3", shape: "circle", radius: 7 },
        {
          label: "5 and above",
          color: "ordinal-5",
          shape: "circle",
          radius: 11,
        },
      ],
    });
  });

  it("lists categories with their shapes, and the other entry last", () => {
    expect(legendFor(SAMPLE_ALERT_LAYER, catalog).entries).toEqual([
      {
        label: "Green alert",
        color: "bluish-green",
        shape: "circle",
        radius: 6,
      },
      { label: "Orange alert", color: "orange", shape: "square", radius: 6 },
      {
        label: "Red alert",
        color: "vermillion",
        shape: "triangle",
        radius: 6,
      },
      { label: "Other", color: "sky-blue", shape: "circle", radius: 6 },
    ]);
  });

  it("lists a fixed color as one entry", () => {
    expect(
      legendFor(
        {
          ...SAMPLE_ALERT_LAYER,
          style: { color: { kind: "fixed", color: "blue", label: "Event" } },
        },
        catalog,
      ).entries,
    ).toEqual([{ label: "Event", color: "blue", shape: "circle", radius: 6 }]);
  });

  it("lists an area style's classes with their words, patterns and widths", () => {
    expect(legendFor(SAMPLE_AREA_LAYER, catalog).entries).toEqual([
      {
        label: "Up to 100 per km²",
        color: "ordinal-1",
        shape: "square",
        radius: 6,
        swatch: "area",
        pattern: "solid",
        dash: "solid",
        width: 1.5,
      },
      {
        label: "100 to 200 per km²",
        color: "ordinal-3",
        shape: "square",
        radius: 6,
        swatch: "area",
        pattern: "dots",
        dash: "solid",
        width: 1.5,
      },
      {
        label: "200 per km² and above",
        color: "ordinal-5",
        shape: "square",
        radius: 6,
        swatch: "area",
        pattern: "crosshatch",
        dash: "solid",
        width: 1.5,
      },
    ]);
  });

  it("lists a line style's classes as line swatches with their dashes", () => {
    const entries = legendFor(SAMPLE_LINE_LAYER, catalog).entries;
    expect(entries.map((entry) => entry.swatch)).toEqual([
      "line",
      "line",
      "line",
    ]);
    expect(
      entries.map((entry) => [entry.label, entry.width, entry.dash]),
    ).toEqual([
      ["Main route", 5, "solid"],
      ["Side route", 3, "dashed"],
      ["Other route", 2.5, "dotted"],
    ]);
  });

  it("names each step of a heatmap's ramp with its density word", () => {
    expect(legendFor(SAMPLE_HEATMAP_LAYER, catalog).entries).toEqual([
      {
        label: "Sparse",
        color: "ordinal-1",
        shape: "square",
        radius: 6,
        swatch: "density",
      },
      {
        label: "Moderate",
        color: "ordinal-3",
        shape: "square",
        radius: 6,
        swatch: "density",
      },
      {
        label: "Dense",
        color: "ordinal-5",
        shape: "square",
        radius: 6,
        swatch: "density",
      },
    ]);
  });

  it("lists every source layer of a vector tile layer in order: areas, roads, then density", () => {
    const labels = legendFor(SAMPLE_VECTOR_LAYER, catalog).entries.map(
      (entry) => entry.label,
    );
    expect(labels).toEqual([
      "Park",
      "Water",
      "Other area",
      "Minor road",
      "Major road",
      "Few events",
      "Some events",
      "Many events",
    ]);
    const swatches = legendFor(SAMPLE_VECTOR_LAYER, catalog).entries.map(
      (entry) => entry.swatch,
    );
    expect(swatches).toEqual([
      "area",
      "area",
      "area",
      "line",
      "line",
      "density",
      "density",
      "density",
    ]);
  });

  it("uses the tile layer's own legend, or none", () => {
    expect(legendFor(SAMPLE_TILE_LAYER, catalog).entries).toEqual([]);
    expect(
      legendFor(
        {
          ...SAMPLE_TILE_LAYER,
          legend: [{ label: "Hazard", color: "blue" }],
        },
        catalog,
      ).entries,
    ).toEqual([{ label: "Hazard", color: "blue", shape: "square", radius: 6 }]);
  });

  it("gives a tile legend row with no color as words only, for a provider that draws its own", () => {
    expect(
      legendFor(
        {
          ...SAMPLE_TILE_LAYER,
          legend: [{ label: "Light rain, green" }],
        },
        catalog,
      ).entries,
    ).toEqual([
      {
        label: "Light rain, green",
        shape: "square",
        radius: 6,
        swatch: "none",
      },
    ]);
  });
});

describe("legendFor with keyed definition text", () => {
  const scripted = new FakeMessageCatalog({
    overrides: {
      "layers.title": "Onder 2,5",
      "layers.intro": "Groen waarskuwing",
      "layers.theFeature": "Geen waarskuwingsvlak",
      "tools.done": "Onder 1 miljoen",
      "tools.pin.heading": "Deursigtigheid",
    },
  });

  it("looks a point step label up and shows a plain one as written", () => {
    const style: PointStyle = {
      color: {
        kind: "steps",
        field: "value",
        steps: [
          {
            min: 0,
            label: "layers.title",
            color: "ordinal-1",
          },
          { min: 3, label: "3 or more", color: "ordinal-3" },
        ],
      },
    };
    const entries = legendFor(
      { ...SAMPLE_FEED_LAYER, style },
      scripted,
    ).entries;
    expect(entries.map((entry) => entry.label)).toEqual([
      "Onder 2,5",
      "3 or more",
    ]);
  });

  it("looks category, other and fixed labels up", () => {
    const category = legendFor(
      {
        ...SAMPLE_ALERT_LAYER,
        style: {
          color: {
            kind: "category",
            field: "level",
            categories: [
              {
                value: "Green",
                label: "layers.intro",
                color: "bluish-green",
              },
            ],
            other: { label: "layers.theFeature", color: "sky-blue" },
          },
        },
      },
      scripted,
    ).entries;
    expect(category.map((entry) => entry.label)).toEqual([
      "Groen waarskuwing",
      "Geen waarskuwingsvlak",
    ]);
    const fixed = legendFor(
      {
        ...SAMPLE_ALERT_LAYER,
        style: {
          color: {
            kind: "fixed",
            color: "blue",
            label: "tools.pin.heading",
          },
        },
      },
      scripted,
    ).entries;
    expect(fixed.map((entry) => entry.label)).toEqual(["Deursigtigheid"]);
  });

  it("looks a shape class label up", () => {
    const entries = legendFor(
      {
        ...SAMPLE_AREA_LAYER,
        style: {
          kind: "shapes",
          geometry: "area",
          color: {
            kind: "steps",
            field: "density",
            steps: [
              {
                min: 0,
                label: "tools.done",
                color: "ordinal-1",
              },
              { min: 10, label: "Ten or more", color: "ordinal-3" },
            ],
          },
        },
      },
      scripted,
    ).entries;
    expect(entries.map((entry) => entry.label)).toEqual([
      "Onder 1 miljoen",
      "Ten or more",
    ]);
  });

  it("looks a heatmap word and a tile legend label up", () => {
    const heat = legendFor(
      {
        ...SAMPLE_HEATMAP_LAYER,
        heatmap: {
          ...SAMPLE_HEATMAP_LAYER.heatmap,
          ramp: ["ordinal-1", "ordinal-3"],
          labels: ["tools.pin.heading", "Dense"],
        },
      },
      scripted,
    ).entries;
    expect(heat.map((entry) => entry.label)).toEqual([
      "Deursigtigheid",
      "Dense",
    ]);
    const tile = legendFor(
      {
        ...SAMPLE_TILE_LAYER,
        legend: [
          { label: "tools.pin.heading", color: "blue" },
          { label: "Plain", color: "orange" },
        ],
      },
      scripted,
    ).entries;
    expect(tile.map((entry) => entry.label)).toEqual([
      "Deursigtigheid",
      "Plain",
    ]);
  });
});
