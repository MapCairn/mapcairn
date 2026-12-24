// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type Bounds,
  boundsOfPaths,
  type ControlValues,
  evaluatePointStyle,
  type FeedLayerDefinition,
  type FeedShapeStyle,
  type FormatterRegistry,
  formatTemplate,
  type HeatmapLayerDefinition,
  type HeatmapSpec,
  heatmapSettings,
  type LatLng,
  type LayerFeature,
  type LayerGeometry,
  type MapFeature,
  type MapHeatmap,
  type MapHeatmapStyle,
  type MapLookRule,
  type MapShapeLook,
  type MapStyledShape,
  type MapStyledShapes,
  type MapVectorSourceLayer,
  type MapVectorTiles,
  type MessageCatalog,
  type PaletteSlot,
  type PointStyle,
  type ShapeAppearance,
  shapeAppearances,
  shapeEvaluator,
  tileUrl,
  toNumber,
  type VectorTileLayerDefinition,
  wrapLongitude,
} from "@mapcairn/core";
import { tokenValues } from "@mapcairn/theme";

const PALETTE: Readonly<Record<string, string>> = tokenValues.dataPalette;

/**
 * The hex value of a palette slot. Definitions name slots, `@mapcairn/theme`
 * holds the values, and the definition schema only accepts slots that exist,
 * so a missing value is a wiring bug.
 *
 * @internal
 */
export function paletteColor(slot: PaletteSlot): string {
  const color = PALETTE[slot];
  if (color === undefined) {
    throw new Error(`The data palette has no color "${slot}".`);
  }
  return color;
}

const toPath = (line: readonly (readonly [number, number])[]): LatLng[] =>
  line.map(([lng, lat]) => ({ lat, lng }));

/** The rings and lines of a geometry, each as its own path (a point is a path of one). */
function pathsOf(geometry: LayerGeometry): LatLng[][] {
  switch (geometry.type) {
    case "Point":
      return [[{ lng: geometry.coordinates[0], lat: geometry.coordinates[1] }]];
    case "LineString":
      return [toPath(geometry.coordinates)];
    case "MultiLineString":
    case "Polygon":
      return geometry.coordinates.map(toPath);
    case "MultiPolygon":
      return geometry.coordinates.flatMap((rings) => rings.map(toPath));
  }
}

/** The most vertices one ring or line contributes to an outline drawn over the map. */
export const MAX_OUTLINE_POINTS = 400;

/** One ring or line of a feature, ready to draw as a path. */
export interface FeatureOutline {
  /** The vertices, in order. */
  readonly points: readonly LatLng[];
  /** True for a polygon ring, whose path closes. */
  readonly closed: boolean;
}

/** Keeps at most `limit` evenly spread positions, always the first and the last. */
function thin(positions: readonly LatLng[], limit: number): LatLng[] {
  if (positions.length <= limit) {
    return [...positions];
  }
  const step = (positions.length - 1) / (limit - 1);
  return Array.from(
    { length: limit },
    (_, index) => positions[Math.round(index * step)] as LatLng,
  );
}

/**
 * The rings and lines of a polygon or line feature, thinned so an outline
 * drawn from them over the map stays cheap to redraw while the map moves. A
 * point has none. `maxPoints` lowers the cap on each ring or line for a mark
 * that is drawn many times at once.
 *
 * @internal
 */
export function featureOutlines(
  feature: LayerFeature,
  maxPoints: number = MAX_OUTLINE_POINTS,
): FeatureOutline[] {
  const { geometry } = feature;
  const toPoints = (line: readonly (readonly [number, number])[]) =>
    thin(
      line.map(([lng, lat]) => ({ lat, lng })),
      maxPoints,
    );
  switch (geometry.type) {
    case "Point":
      return [];
    case "LineString":
      return [{ points: toPoints(geometry.coordinates), closed: false }];
    case "MultiLineString":
      return geometry.coordinates.map((line) => ({
        points: toPoints(line),
        closed: false,
      }));
    case "Polygon":
      return geometry.coordinates.map((ring) => ({
        points: toPoints(ring),
        closed: true,
      }));
    case "MultiPolygon":
      return geometry.coordinates.flatMap((rings) =>
        rings.map((ring) => ({ points: toPoints(ring), closed: true })),
      );
  }
}

/**
 * The box around a feature's geometry, or null when it has no coordinates.
 * It holds every vertex and every edge taken the short way round, so a polygon
 * wider than half the globe is fitted on the side it covers. Across the
 * antimeridian `east` passes 180 (see `boundsOfPaths`).
 *
 * @internal
 */
export function featureBounds(feature: LayerFeature): Bounds | null {
  return boundsOfPaths(pathsOf(feature.geometry)) ?? null;
}

/**
 * Where a feature is: a point's own position, and for a polygon or line the
 * center of its box. Null when the geometry has no coordinates.
 *
 * @internal
 */
export function featurePosition(feature: LayerFeature): LatLng | null {
  const bounds = featureBounds(feature);
  return bounds
    ? {
        lat: (bounds.south + bounds.north) / 2,
        lng: wrapLongitude((bounds.west + bounds.east) / 2),
      }
    : null;
}

function toMapLook(look: ShapeAppearance): MapShapeLook {
  return {
    color: paletteColor(look.color),
    fillOpacity: look.fillOpacity,
    pattern: look.pattern,
    dash: look.dash,
    width: look.width,
  };
}

/**
 * Turns a shape style's color rule into the rule a vector tile engine
 * evaluates for each feature: categories become cases with the other class
 * as the fallback, and steps and equal intervals become ascending minimums.
 *
 * @internal
 */
export function toLookRule(style: FeedShapeStyle): MapLookRule {
  const classes = shapeAppearances(style).map(toMapLook);
  const at = (index: number) => classes[index] as MapShapeLook;
  const { color } = style;
  switch (color.kind) {
    case "fixed":
      return { kind: "fixed", look: at(0) };
    case "category":
      return {
        kind: "category",
        field: color.field,
        cases: color.categories.map((category, index) => ({
          value: category.value,
          look: at(index),
        })),
        fallback: at(color.categories.length),
      };
    case "steps":
      return {
        kind: "steps",
        field: color.field,
        steps: color.steps.map((step, index) => ({
          min: step.min,
          look: at(index),
        })),
      };
    case "intervals": {
      const width = (color.max - color.min) / color.ramp.length;
      return {
        kind: "steps",
        field: color.field,
        steps: color.ramp.map((_, index) => ({
          min: color.min + index * width,
          look: at(index),
        })),
      };
    }
  }
}

/** The engine's source for a definition's vector tiles, with the tile URL filled from the controls. */
function toMapSource(
  definition: VectorTileLayerDefinition,
  controls: ControlValues,
  now: number,
) {
  return {
    tiles: tileUrl(definition, controls, now),
    minZoom: definition.source.minZoom ?? 0,
    maxZoom: definition.source.maxZoom,
    ...(definition.source.encoding
      ? { encoding: definition.source.encoding }
      : {}),
  };
}

/**
 * The vector tile layer for the polygon and line source layers of a
 * definition, with each rule, window and label worked out. Heatmap source
 * layers are drawn separately (see {@link toVectorHeatmaps}).
 *
 * @internal
 */
export function toMapVector(
  definition: VectorTileLayerDefinition,
  controls: ControlValues,
  now: number,
): MapVectorTiles {
  return {
    source: toMapSource(definition, controls, now),
    layers: definition.sourceLayers.flatMap((layer): MapVectorSourceLayer[] => {
      if ("heatmap" in layer) {
        return [];
      }
      const { style } = layer;
      return [
        {
          sourceLayer: layer.sourceLayer,
          geometry: style.geometry,
          rule: toLookRule(style),
          ...(layer.minZoom !== undefined ? { minZoom: layer.minZoom } : {}),
          ...(layer.maxZoom !== undefined ? { maxZoom: layer.maxZoom } : {}),
          ...(style.label
            ? {
                label: {
                  field: style.label.template.slice(1, -1),
                  ...(style.label.minZoom !== undefined
                    ? { minZoom: style.label.minZoom }
                    : {}),
                },
              }
            : {}),
        },
      ];
    }),
    ...(definition.minZoom !== undefined
      ? { minZoom: definition.minZoom }
      : {}),
    ...(definition.maxZoom !== undefined
      ? { maxZoom: definition.maxZoom }
      : {}),
  };
}

function heatmapStyle(
  spec: HeatmapSpec,
  controls: ControlValues,
): MapHeatmapStyle {
  return {
    ...heatmapSettings(spec, controls),
    ramp: spec.ramp.map(paletteColor),
  };
}

/**
 * A heatmap of a feed or query layer's points, weighted by its weight field.
 *
 * @internal
 */
export function toMapHeatmap(
  definition: HeatmapLayerDefinition,
  features: readonly LayerFeature[],
  controls: ControlValues,
): MapHeatmap {
  const { weightField } = definition.heatmap;
  return {
    source: {
      kind: "points",
      points: features.flatMap((feature) => {
        if (feature.geometry.type !== "Point") {
          return [];
        }
        const weight = weightField
          ? toNumber(feature.fields[weightField])
          : null;
        const [lng, lat] = feature.geometry.coordinates;
        return [
          {
            position: { lat, lng },
            weight: weight !== null && Number.isFinite(weight) ? weight : 1,
          },
        ];
      }),
    },
    style: heatmapStyle(definition.heatmap, controls),
  };
}

/**
 * One heatmap for each heatmap source layer of a vector tile definition, in
 * order, shown where the layer's zoom window and its own overlap.
 *
 * @internal
 */
export function toVectorHeatmaps(
  definition: VectorTileLayerDefinition,
  controls: ControlValues,
  now: number,
): MapHeatmap[] {
  return definition.sourceLayers.flatMap((layer): MapHeatmap[] => {
    if (!("heatmap" in layer)) {
      return [];
    }
    const minZoom = Math.max(definition.minZoom ?? 0, layer.minZoom ?? 0);
    const maxZoom = Math.min(
      definition.maxZoom ?? Number.POSITIVE_INFINITY,
      layer.maxZoom ?? Number.POSITIVE_INFINITY,
    );
    return [
      {
        source: {
          kind: "vector",
          source: toMapSource(definition, controls, now),
          sourceLayer: layer.sourceLayer,
          ...(layer.heatmap.weightField
            ? { weightField: layer.heatmap.weightField }
            : {}),
          ...(minZoom > 0 ? { minZoom } : {}),
          ...(Number.isFinite(maxZoom) ? { maxZoom } : {}),
        },
        style: heatmapStyle(layer.heatmap, controls),
      },
    ];
  });
}

/**
 * Works out how each polygon or line of a feed layer is drawn, with its label
 * text, so the map adapter gets plain colors, widths and patterns and needs
 * no style rule. Features of the geometry the style does not draw are skipped.
 *
 * @internal
 */
export function toStyledShapes(
  definition: FeedLayerDefinition<FeedShapeStyle>,
  features: readonly LayerFeature[],
  formatters: FormatterRegistry,
  now: number,
  catalog: MessageCatalog,
): MapStyledShapes {
  const { style } = definition;
  const evaluate = shapeEvaluator(style, catalog);
  const drawn =
    style.geometry === "area"
      ? ["Polygon", "MultiPolygon"]
      : ["LineString", "MultiLineString"];
  const shapes = features.flatMap((feature): MapStyledShape[] => {
    if (!drawn.includes(feature.geometry.type)) {
      return [];
    }
    const look = evaluate(feature.fields);
    const label = style.label
      ? formatTemplate(style.label.template, feature.fields, formatters, {
          now,
          catalog,
        })
      : null;
    return [
      {
        id: feature.id,
        geometry: feature.geometry,
        look: {
          color: paletteColor(look.color),
          fillOpacity: look.fillOpacity,
          pattern: look.pattern,
          dash: look.dash,
          width: look.width,
        },
        ...(label ? { label } : {}),
      },
    ];
  });
  return {
    geometry: style.geometry,
    shapes,
    ...(style.label?.minZoom !== undefined
      ? { labelMinZoom: style.label.minZoom }
      : {}),
  };
}

/**
 * Works out how each point of a feed layer is drawn, so the map adapter gets
 * plain colors, sizes and shapes and needs no style rule.
 *
 * @internal
 */
export function toMapFeatures(
  style: PointStyle,
  features: readonly LayerFeature[],
): MapFeature[] {
  return features.flatMap((feature) => {
    const position =
      feature.geometry.type === "Point" ? featurePosition(feature) : null;
    if (!position) {
      return [];
    }
    const marker = evaluatePointStyle(style, feature.fields);
    return [
      {
        id: feature.id,
        position,
        color: paletteColor(marker.color),
        radius: marker.radius,
        shape: marker.shape,
      },
    ];
  });
}
