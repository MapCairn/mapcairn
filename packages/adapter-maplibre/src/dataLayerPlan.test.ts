// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapStyledShapes } from "@mapcairn/core";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import type { Map as MapLibreMap, StyleSpecification } from "maplibre-gl";
import { describe, expect, it, vi } from "vitest";
import {
  basemapFont,
  type DataLayer,
  type DrawPlan,
  dataLayerEngineIds,
  planDataLayer,
  tileTemplateOf,
} from "./dataLayerPlan";

const LOOK = {
  colour: "#0072b2",
  fillOpacity: 0.5,
  pattern: "solid",
  dash: "solid",
  width: 1,
} as const;

const LINES: MapStyledShapes = {
  geometry: "line",
  shapes: [
    {
      id: "main",
      geometry: {
        type: "LineString",
        coordinates: [
          [2, 48],
          [3, 49],
        ],
      },
      look: LOOK,
      label: "Main",
    },
  ],
};

const mapWith = (style: unknown) =>
  ({ getStyle: () => style }) as unknown as MapLibreMap;

describe("dataLayerEngineIds", () => {
  it("starts every id with the mapcairn prefix so none meets a basemap id", () => {
    expect(
      Object.values(dataLayerEngineIds("a")).every((id) =>
        id.startsWith("mapcairn:a"),
      ),
    ).toBe(true);
  });
});

describe("planDataLayer", () => {
  it("never asks for the label font of a kind that draws no labels", () => {
    const labelFont = vi.fn(() => ["Font"]);
    const layers: DataLayer[] = [
      { kind: "features", features: [] },
      {
        kind: "tiles",
        overlay: { tiles: "t/{z}", tileSize: 256, maxzoom: 5, opacity: 1 },
      },
      { kind: "shapes", shapes: { colour: "#000", geometries: [] } },
    ];
    for (const layer of layers) {
      planDataLayer("a", layer, labelFont);
    }
    expect(labelFont).not.toHaveBeenCalled();
  });

  it("adds a label layer only when there is a font", () => {
    const layer: DataLayer = { kind: "styled", layer: LINES };
    const labelled = planDataLayer("a", layer, () => ["Font"]);
    const plain = planDataLayer("a", layer, () => undefined);
    expect(labelled.layers).toHaveLength(plain.layers.length + 1);
    expect(labelled.layers.at(-1)?.id).toBe("mapcairn:a:styled-label");
  });

  it("lists the engine layers a tap can land on", () => {
    const plan = planDataLayer(
      "a",
      { kind: "styled", layer: LINES },
      () => undefined,
    );
    expect(plan.lines?.length).toBeGreaterThan(0);
    expect(plan.polygons).toEqual([]);
  });
});

describe("a shape layer's dash", () => {
  const lineOf = (dash?: "solid" | "dashed" | "dotted") =>
    planDataLayer(
      "a",
      {
        kind: "shapes",
        shapes: {
          colour: "#d55e00",
          geometries: [],
          ...(dash ? { dash } : {}),
        },
      },
      () => undefined,
    ).layers.find((layer) => layer.id.endsWith(":line"));

  it("dashes the line and outline layer for a dashed look", () => {
    expect(lineOf("dashed")?.paint).toMatchObject({
      "line-dasharray": [3, 2],
    });
    expect(lineOf("dotted")?.paint).toMatchObject({
      "line-dasharray": [1, 2],
    });
  });

  it("draws a solid line when the look is solid or none is given", () => {
    expect(lineOf("solid")?.paint).not.toHaveProperty("line-dasharray");
    expect(lineOf()?.paint).not.toHaveProperty("line-dasharray");
  });
});

describe("tileTemplateOf", () => {
  const VECTOR = {
    tiles: "https://v.test/{z}/{x}/{y}.pbf",
    minzoom: 0,
    maxzoom: 9,
  };
  const HEAT_STYLE = {
    radius: 20,
    intensity: 1,
    opacity: 0.8,
    ramp: ["#fee8c8", "#e34a33"],
  };
  const plan = (layer: DataLayer) => planDataLayer("a", layer, () => undefined);

  it("finds the template of every kind of layer that requests tiles", () => {
    expect(
      tileTemplateOf(
        plan({
          kind: "tiles",
          overlay: {
            tiles: "https://t.test/{z}/{x}/{y}.png",
            tileSize: 256,
            maxzoom: 5,
            opacity: 1,
          },
        }).source,
      ),
    ).toBe("https://t.test/{z}/{x}/{y}.png");
    expect(
      tileTemplateOf(
        plan({
          kind: "vector",
          tiles: {
            source: VECTOR,
            layers: [
              {
                sourceLayer: "area",
                geometry: "area",
                rule: { kind: "fixed", look: LOOK },
              },
            ],
          },
        }).source,
      ),
    ).toBe(VECTOR.tiles);
    expect(
      tileTemplateOf(
        plan({
          kind: "heatmap",
          heatmap: {
            source: { kind: "vector", source: VECTOR, sourceLayer: "points" },
            style: HEAT_STYLE,
          },
        }).source,
      ),
    ).toBe(VECTOR.tiles);
  });

  it("finds none for a layer that holds its own data", () => {
    const layers: DataLayer[] = [
      { kind: "features", features: [] },
      { kind: "shapes", shapes: { colour: "#000", geometries: [] } },
      { kind: "styled", layer: LINES },
      {
        kind: "heatmap",
        heatmap: { source: { kind: "points", points: [] }, style: HEAT_STYLE },
      },
    ];
    for (const layer of layers) {
      expect(tileTemplateOf(plan(layer).source)).toBeUndefined();
    }
  });
});

describe("basemapFont", () => {
  const symbol = (font: unknown) => ({
    type: "symbol",
    layout: { "text-font": font },
  });

  it("is undefined without a glyph server", () => {
    expect(
      basemapFont(mapWith({ layers: [symbol(["Noto"])] })),
    ).toBeUndefined();
  });

  it("takes the first literal stack, unwrapping a literal expression", () => {
    const style = {
      glyphs: "g/{fontstack}",
      layers: [
        symbol(["get", "font"]),
        symbol(["literal", ["Noto Sans"]]),
        symbol(["Other"]),
      ],
    };
    expect(basemapFont(mapWith(style))).toEqual(["Noto Sans"]);
  });

  it("is undefined when no symbol layer names a stack", () => {
    const style = { glyphs: "g/{fontstack}", layers: [{ type: "line" }] };
    expect(basemapFont(mapWith(style))).toBeUndefined();
  });
});

const AREA = {
  type: "Polygon",
  coordinates: [
    [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ],
  ],
} as const;

const LINE = {
  type: "LineString",
  coordinates: [
    [0, 0],
    [1, 1],
  ],
} as const;

const HEATMAP = {
  radius: 20,
  intensity: 1,
  opacity: 0.8,
  ramp: ["#fee8c8", "#e34a33"],
} as const;

const VECTOR_TILES = {
  tiles: "https://v.test/{z}/{x}/{y}.pbf",
  minzoom: 0,
  maxzoom: 9,
} as const;

/** Wraps a plan in the smallest style the validator reads. */
function styleOf(plan: DrawPlan): StyleSpecification {
  return {
    version: 8,
    sources: { [dataLayerEngineIds("a").source]: plan.source },
    layers: [...plan.layers],
  } as StyleSpecification;
}

/** The validator's messages for a plan, empty when every layer and expression is valid. */
function errorsOf(plan: DrawPlan): string[] {
  return validateStyleMin(styleOf(plan)).map((error) => error.message);
}

describe("style validation", () => {
  it("validates every kind of layer the adapter builds", () => {
    const layers: readonly DataLayer[] = [
      {
        kind: "features",
        features: [
          {
            id: "point",
            position: { lng: 1, lat: 2 },
            colour: "#0072b2",
            radius: 6,
            shape: "circle",
          },
        ],
      },
      {
        kind: "tiles",
        overlay: {
          tiles: "https://t.test/{z}/{x}/{y}.png",
          tileSize: 256,
          maxzoom: 5,
          opacity: 0.5,
        },
      },
      {
        kind: "shapes",
        shapes: { colour: "#0072b2", geometries: [AREA, LINE] },
      },
      {
        kind: "styled",
        layer: {
          geometry: "area",
          shapes: [{ id: "area", geometry: AREA, look: LOOK, label: "Area" }],
        },
      },
      {
        kind: "styled",
        layer: {
          geometry: "area",
          shapes: [
            {
              id: "patterned",
              geometry: AREA,
              look: { ...LOOK, pattern: "stripes", dash: "dashed" },
              label: "Patterned",
            },
          ],
        },
      },
      {
        kind: "styled",
        layer: {
          geometry: "line",
          shapes: [{ id: "line", geometry: LINE, look: LOOK, label: "Line" }],
        },
      },
      {
        kind: "styled",
        layer: {
          geometry: "line",
          shapes: [
            {
              id: "dashed",
              geometry: LINE,
              look: { ...LOOK, dash: "dashed" },
              label: "Dashed",
            },
          ],
        },
      },
      {
        kind: "vector",
        tiles: {
          source: { ...VECTOR_TILES, encoding: "mlt" },
          layers: [
            {
              sourceLayer: "area",
              geometry: "area",
              rule: { kind: "fixed", look: LOOK },
              label: { field: "name" },
            },
            {
              sourceLayer: "line",
              geometry: "line",
              rule: {
                kind: "category",
                field: "kind",
                cases: [{ value: "a", look: LOOK }],
                fallback: LOOK,
              },
              label: { field: "name" },
            },
            {
              sourceLayer: "stepped",
              geometry: "area",
              rule: {
                kind: "steps",
                field: "value",
                steps: [
                  { min: 0, look: LOOK },
                  { min: 10, look: { ...LOOK, pattern: "dots" } },
                ],
              },
            },
          ],
        },
      },
      {
        kind: "heatmap",
        heatmap: {
          source: {
            kind: "points",
            points: [{ position: { lng: 1, lat: 2 }, weight: 2 }],
          },
          style: HEATMAP,
        },
      },
      {
        kind: "heatmap",
        heatmap: {
          source: {
            kind: "vector",
            source: VECTOR_TILES,
            sourceLayer: "points",
            weightField: "count",
          },
          style: HEATMAP,
        },
      },
    ];
    for (const layer of layers) {
      const plan = planDataLayer("a", layer, () => ["Noto Sans Regular"]);
      expect(errorsOf(plan), layer.kind).toEqual([]);
    }
  });

  it("fails a style with a misspelt layer type, so the validator is read", () => {
    const plan = planDataLayer(
      "a",
      {
        kind: "tiles",
        overlay: {
          tiles: "https://t.test/{z}/{x}/{y}.png",
          tileSize: 256,
          maxzoom: 5,
          opacity: 0.5,
        },
      },
      () => undefined,
    );
    const style = styleOf(plan);
    const broken = {
      ...style,
      layers: style.layers.map((layer) => ({
        ...layer,
        type: "not-a-layer",
      })),
    } as unknown as StyleSpecification;
    expect(validateStyleMin(broken).map((error) => error.message)).toEqual(
      expect.arrayContaining([expect.stringContaining("expected one of")]),
    );
  });
});
