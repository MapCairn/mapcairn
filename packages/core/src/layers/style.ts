// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { resolveText } from "../messages/resolveText";
import type { FieldValue } from "../ports/layers";
import type { DefinitionText, MessageCatalog } from "../ports/messages";
import {
  type FeedShapeStyle,
  type FillPattern,
  type HeatmapSpec,
  isFeedLayer,
  isHeatmapLayer,
  isShapeStyle,
  isVectorTileLayer,
  type LayerDefinition,
  type LineDash,
  type MarkerShape,
  type PaletteSlot,
  type PointStyle,
} from "./definition";
import { stepFor, toNumber } from "./numbers";
import { shapeClasses } from "./shapeStyle";

/**
 * The radius in pixels of a marker whose style has no size rule.
 *
 * @internal
 */
export const DEFAULT_MARKER_RADIUS = 6;

/**
 * How one feature is drawn, worked out from its definition's style.
 *
 * @internal
 */
export interface MarkerStyle {
  /** The palette slot the marker is filled with. */
  readonly color: PaletteSlot;
  /** The marker's radius in CSS pixels. */
  readonly radius: number;
  /** The marker's shape. */
  readonly shape: MarkerShape;
  /**
   * The words for the color, such as `Orange alert`, for the list and card,
   * as the definition writes them: a message key, a host text or a plain
   * string, which `resolveText` turns into text in the active language.
   */
  readonly label: DefinitionText;
}

/**
 * One line of a legend.
 */
export interface LegendEntry {
  /** The row's words. */
  readonly label: string;
  /** The palette slot of the glyph. Absent for a words-only row. */
  readonly color?: PaletteSlot;
  /** The marker shape of the glyph. */
  readonly shape: MarkerShape;
  /** The glyph's radius in CSS pixels. */
  readonly radius: number;
  /**
   * What the swatch draws. A marker (the default) uses `shape` and `radius`;
   * an area or a line also uses `pattern`, `dash` and `width`, so the key
   * shows every signal the map does. `none` is a words-only row, for imagery
   * whose provider draws the colors.
   */
  readonly swatch?: "marker" | "area" | "line" | "density" | "none";
  /** The hatching of an area glyph. */
  readonly pattern?: FillPattern;
  /** The dashing of a line glyph. */
  readonly dash?: LineDash;
  /** The stroke width of a line glyph, in pixels. */
  readonly width?: number;
}

/** A layer's legend, derived from its style so the two cannot disagree. */
export interface Legend {
  /** The rows of the key, in the order the layer's style lists them. */
  readonly entries: readonly LegendEntry[];
}

function radiusFor(style: PointStyle, value: number | null): number {
  if (!style.size) {
    return DEFAULT_MARKER_RADIUS;
  }
  return stepFor(style.size.stops, ([min]) => min, value)[1];
}

/**
 * Works out a feature's color, size, shape and label from a point style.
 *
 * @internal
 */
export function evaluatePointStyle(
  style: PointStyle,
  fields: Readonly<Record<string, FieldValue>>,
): MarkerStyle {
  const shape = style.shape ?? "circle";
  const size = style.size ? toNumber(fields[style.size.field]) : null;
  const radius = radiusFor(style, size);
  const { color } = style;
  switch (color.kind) {
    case "fixed":
      return { color: color.color, radius, shape, label: color.label };
    case "steps": {
      const step = stepFor(
        color.steps,
        (item) => item.min,
        toNumber(fields[color.field]),
      );
      return { color: step.color, radius, shape, label: step.label };
    }
    case "category": {
      const value = fields[color.field];
      const category = color.categories.find((item) => item.value === value);
      return category
        ? {
            color: category.color,
            radius,
            shape: category.shape ?? shape,
            label: category.label,
          }
        : {
            color: color.other.color,
            radius,
            shape,
            label: color.other.label,
          };
    }
  }
}

function pointLegend(
  style: PointStyle,
  catalog: MessageCatalog,
): LegendEntry[] {
  const shape = style.shape ?? "circle";
  const { color } = style;
  switch (color.kind) {
    case "fixed":
      return [
        {
          label: resolveText(catalog, color.label),
          color: color.color,
          shape,
          radius: DEFAULT_MARKER_RADIUS,
        },
      ];
    case "steps":
      return color.steps.map((step) => ({
        label: resolveText(catalog, step.label),
        color: step.color,
        shape,
        radius:
          style.size?.field === color.field
            ? radiusFor(style, step.min)
            : DEFAULT_MARKER_RADIUS,
      }));
    case "category":
      return [
        ...color.categories.map((category) => ({
          label: resolveText(catalog, category.label),
          color: category.color,
          shape: category.shape ?? shape,
          radius: DEFAULT_MARKER_RADIUS,
        })),
        {
          label: resolveText(catalog, color.other.label),
          color: color.other.color,
          shape,
          radius: DEFAULT_MARKER_RADIUS,
        },
      ];
  }
}

function heatmapLegend(
  heatmap: HeatmapSpec,
  catalog: MessageCatalog,
): LegendEntry[] {
  return heatmap.ramp.map((color, index) => ({
    label: resolveText(catalog, heatmap.labels[index] ?? ""),
    color,
    shape: "square" as const,
    radius: DEFAULT_MARKER_RADIUS,
    swatch: "density" as const,
  }));
}

function shapeLegend(
  style: FeedShapeStyle,
  catalog: MessageCatalog,
): LegendEntry[] {
  return shapeClasses(style, catalog).map((item) => ({
    label: item.label,
    color: item.color,
    shape: "square" as const,
    radius: DEFAULT_MARKER_RADIUS,
    swatch: style.geometry,
    pattern: item.pattern,
    dash: item.dash,
    width: item.width,
  }));
}

/**
 * A layer's legend. For a feed it lists each color with its words, its
 * shape and the size it draws; for a tile layer it is the definition's own
 * legend, drawn as squares, or nothing. The words for an interval are written
 * in `catalog`'s language.
 */
export function legendFor(
  definition: LayerDefinition,
  catalog: MessageCatalog,
): Legend {
  if (isFeedLayer(definition)) {
    const { style } = definition;
    return {
      entries: isShapeStyle(style)
        ? shapeLegend(style, catalog)
        : pointLegend(style, catalog),
    };
  }
  if (isHeatmapLayer(definition)) {
    return { entries: heatmapLegend(definition.heatmap, catalog) };
  }
  if (isVectorTileLayer(definition)) {
    return {
      entries: definition.sourceLayers.flatMap((layer) =>
        "heatmap" in layer
          ? heatmapLegend(layer.heatmap, catalog)
          : shapeLegend(layer.style, catalog),
      ),
    };
  }
  return {
    entries: (definition.legend ?? []).map((entry) => ({
      label: resolveText(catalog, entry.label),
      ...(entry.color === undefined
        ? { swatch: "none" as const }
        : { color: entry.color }),
      shape: "square" as const,
      radius: DEFAULT_MARKER_RADIUS,
    })),
  };
}
