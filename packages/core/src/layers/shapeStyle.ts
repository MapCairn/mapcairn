// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { formatLocale, formatNumber } from "../format/format";
import { resolveText } from "../messages/resolveText";
import type { FieldValue } from "../ports/layers";
import type { DefinitionText, MessageCatalog } from "../ports/messages";
import type {
  FeedShapeStyle,
  FillPattern,
  LineDash,
  PaletteSlot,
  ShapeIntervalColor,
  ShapeMarks,
} from "./definition";
import { toNumber } from "./numbers";
import { resolveLayerTemplate } from "./template";

/**
 * Stroke width in pixels of a polygon's outline when the style names none.
 *
 * @internal
 */
export const DEFAULT_AREA_WIDTH = 1.5;

/**
 * Stroke width in pixels of a line when the style names none.
 *
 * @internal
 */
export const DEFAULT_LINE_WIDTH = 2.5;

/**
 * Opacity of a polygon's fill when the style names none.
 *
 * @internal
 */
export const DEFAULT_FILL_OPACITY = 0.55;

/**
 * How one polygon or line is drawn, worked out from its definition's style, without its words.
 *
 * @internal
 */
export interface ShapeAppearance {
  /** The palette slot the shape is drawn in. */
  readonly color: PaletteSlot;
  /** The hatching over a polygon, or `none`. */
  readonly pattern: FillPattern;
  /** The dashing of the outline or line. */
  readonly dash: LineDash;
  /** The outline or line width in pixels. */
  readonly width: number;
  /** How opaque a polygon's fill is, 0 to 1. */
  readonly fillOpacity: number;
}

/**
 * How one polygon or line is drawn, and the words for its class.
 *
 * @internal
 */
export interface ShapeLook extends ShapeAppearance {
  /** The words for the class, such as `10 to 99`, for the legend, list and card. */
  readonly label: string;
}

const MAX_FRACTION_DIGITS = 2;

/** One class of a style: how it is drawn, and its words, which an interval writes in the language it is asked for. */
interface ShapeClass {
  readonly appearance: ShapeAppearance;
  readonly label: (catalog: MessageCatalog) => string;
}

function defaults(style: FeedShapeStyle, marks: ShapeMarks) {
  return {
    pattern: marks.pattern ?? "solid",
    dash: marks.dash ?? style.dash ?? "solid",
    width:
      marks.width ??
      style.width ??
      (style.geometry === "area" ? DEFAULT_AREA_WIDTH : DEFAULT_LINE_WIDTH),
    fillOpacity: style.fillOpacity ?? DEFAULT_FILL_OPACITY,
  } as const;
}

function classOf(
  style: FeedShapeStyle,
  color: PaletteSlot,
  label: DefinitionText | ShapeClass["label"],
  marks: ShapeMarks,
): ShapeClass {
  return {
    appearance: { color, ...defaults(style, marks) },
    label:
      typeof label === "function"
        ? label
        : (catalog) => resolveText(catalog, label),
  };
}

function intervalLabel(
  color: ShapeIntervalColor,
  index: number,
  width: number,
  catalog: MessageCatalog,
): string {
  const unit =
    color.unit === undefined ? "" : resolveLayerTemplate(color.unit, catalog);
  const last = color.ramp.length - 1;
  const figure = (value: number) =>
    formatNumber(value, formatLocale(catalog), {
      maximumFractionDigits: MAX_FRACTION_DIGITS,
    });
  const low = figure(color.min + index * width);
  const high = figure(color.min + (index + 1) * width);
  if (index === 0) {
    return catalog.t("layers.interval.upTo", { high, unit });
  }
  return index === last
    ? catalog.t("layers.interval.andAbove", { low, unit })
    : catalog.t("layers.interval.range", { low, high, unit });
}

function intervalClasses(
  style: FeedShapeStyle,
  color: ShapeIntervalColor,
): ShapeClass[] {
  const width = (color.max - color.min) / color.ramp.length;
  return color.ramp.map((slot, index) =>
    classOf(
      style,
      slot,
      (catalog) => intervalLabel(color, index, width, catalog),
      {
        pattern: color.patterns?.[index],
        dash: color.dashes?.[index],
        width: color.widths?.[index],
      },
    ),
  );
}

function classesOf(style: FeedShapeStyle): readonly ShapeClass[] {
  const { color } = style;
  switch (color.kind) {
    case "fixed":
      return [classOf(style, color.color, color.label, color)];
    case "category":
      return [
        ...color.categories.map((category) =>
          classOf(style, category.color, category.label, category),
        ),
        classOf(style, color.other.color, color.other.label, color.other),
      ];
    case "steps":
      return color.steps.map((step) =>
        classOf(style, step.color, step.label, step),
      );
    case "intervals":
      return intervalClasses(style, color);
  }
}

/**
 * How every class of a style is drawn, in legend order, with defaults filled
 * in. It carries no words, so it needs no language: it is what a map engine
 * draws from.
 *
 * @internal
 */
export function shapeAppearances(
  style: FeedShapeStyle,
): readonly ShapeAppearance[] {
  return classesOf(style).map(({ appearance }) => appearance);
}

/**
 * Every class of a style in legend order: the categories and then the class
 * for other values, the steps, the equal intervals worked out from the range,
 * or the one fixed class. Defaults are filled in, so a legend, a map and a
 * list read the same values. The words for an interval are written in
 * `catalog`'s language.
 *
 * @internal
 */
export function shapeClasses(
  style: FeedShapeStyle,
  catalog: MessageCatalog,
): readonly ShapeLook[] {
  return classesOf(style).map(({ appearance, label }) => ({
    ...appearance,
    label: label(catalog),
  }));
}

/**
 * Picks a feature's {@link ShapeLook} from its fields.
 *
 * @internal
 */
export type ShapeEvaluator = (
  fields: Readonly<Record<string, FieldValue>>,
) => ShapeLook;

/**
 * Prepares a style once, so drawing thousands of features does not work out
 * its classes for each one. A value that is missing or unreadable falls in
 * the other class (categories) or the first class (steps and intervals).
 *
 * @internal
 */
export function shapeEvaluator(
  style: FeedShapeStyle,
  catalog: MessageCatalog,
): ShapeEvaluator {
  const { color } = style;
  const classes = shapeClasses(style, catalog);
  const pick = (index: number) => classes[index] as ShapeLook;
  switch (color.kind) {
    case "fixed":
      return () => pick(0);
    case "category":
      return (fields) => {
        const index = color.categories.findIndex(
          (category) => category.value === fields[color.field],
        );
        return pick(index === -1 ? color.categories.length : index);
      };
    case "steps":
      return (fields) => {
        const value = toNumber(fields[color.field]);
        let index = 0;
        if (value !== null) {
          color.steps.forEach((step, position) => {
            if (step.min <= value) {
              index = position;
            }
          });
        }
        return pick(index);
      };
    case "intervals": {
      const width = (color.max - color.min) / color.ramp.length;
      return (fields) => {
        const value = toNumber(fields[color.field]);
        const raw =
          value === null ? 0 : Math.floor((value - color.min) / width);
        return pick(Math.min(Math.max(raw, 0), color.ramp.length - 1));
      };
    }
  }
}

/**
 * Works out one polygon's or line's look from a style and the feature's fields.
 *
 * @internal
 */
export function evaluateShapeStyle(
  style: FeedShapeStyle,
  fields: Readonly<Record<string, FieldValue>>,
  catalog: MessageCatalog,
): ShapeLook {
  return shapeEvaluator(style, catalog)(fields);
}
