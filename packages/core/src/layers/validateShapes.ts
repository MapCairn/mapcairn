// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { parseTemplate } from "./template";
import {
  checkColorSlot,
  checkTemplate,
  isCategoryValue,
  isDefinitionText,
  isObject,
  type Json,
  layerTextSource,
  list,
  type Problems,
  type ValidationOptions,
} from "./validateSupport";

const PATTERNS = ["solid", "stripes", "dots", "crosshatch"];
const DASHES = ["solid", "dashed", "dotted"];
const MIN_WIDTH = 0.5;
const MAX_WIDTH = 12;
const MIN_CLASSES = 2;
const MAX_CLASSES = 7;
const MAX_LABEL_ZOOM = 24;

function isWidth(value: unknown): boolean {
  return typeof value === "number" && value >= MIN_WIDTH && value <= MAX_WIDTH;
}

function checkWidth(problems: Problems, value: unknown, path: string): void {
  if (value !== undefined && !isWidth(value)) {
    problems.add(path, `must be from ${MIN_WIDTH} to ${MAX_WIDTH} pixels`);
  }
}

function checkDash(problems: Problems, value: unknown, path: string): void {
  if (value !== undefined && !DASHES.includes(value as string)) {
    problems.add(path, `must be one of ${DASHES.join(", ")}`);
  }
}

function checkPattern(
  problems: Problems,
  value: unknown,
  path: string,
  geometry: unknown,
): void {
  if (value === undefined) {
    return;
  }
  if (!PATTERNS.includes(value as string)) {
    problems.add(path, `must be one of ${PATTERNS.join(", ")}`);
  } else if (geometry === "line" && value !== "solid") {
    problems.add(path, "a pattern needs an area style");
  }
}

/** Checks the marks a class may carry. */
function checkMarks(
  problems: Problems,
  marks: Json,
  path: string,
  geometry: unknown,
): void {
  checkPattern(problems, marks.pattern, `${path}.pattern`, geometry);
  checkDash(problems, marks.dash, `${path}.dash`);
  checkWidth(problems, marks.width, `${path}.width`);
}

/**
 * The decoded field names a style may read, or `null` for a vector tile
 * layer, where a style reads tile properties by name and no field map exists.
 */
export type FieldNames = readonly string[] | null;

/** A tile property name. */
export const PROPERTY_NAME = /^[A-Za-z_][A-Za-z0-9_:-]*$/;

function checkField(
  problems: Problems,
  field: unknown,
  fields: FieldNames,
): void {
  const known =
    fields === null
      ? typeof field === "string" && PROPERTY_NAME.test(field)
      : fields.includes(field as string);
  if (!known) {
    problems.add(
      "style.color.field",
      fields === null ? "must be a tile property name" : "is not a field",
    );
  }
}

/** The marks of each class of a rule, in class order, for the second-signal check. */
interface ClassMarks {
  readonly patterns: readonly unknown[];
  readonly dashes: readonly unknown[];
  readonly widths: readonly unknown[];
}

function marksOf(classes: readonly Json[]): ClassMarks {
  return {
    patterns: classes.map((item) => item.pattern ?? "solid"),
    dashes: classes.map((item) => item.dash ?? "solid"),
    widths: classes.map((item) => item.width ?? null),
  };
}

function allDistinct(values: readonly unknown[]): boolean {
  return new Set(values).size === values.length;
}

function checkCategories(
  problems: Problems,
  color: Json,
  geometry: unknown,
  fields: FieldNames,
): ClassMarks | null {
  checkField(problems, color.field, fields);
  if (!problems.list(color.categories, "style.color.categories")) {
    return null;
  }
  const categories = color.categories.map((item) =>
    isObject(item) ? item : {},
  );
  categories.forEach((category, index) => {
    const path = `style.color.categories[${index}]`;
    if (!isCategoryValue(category.value)) {
      problems.add(`${path}.value`, "must be text or a finite number");
    }
    checkColorSlot(problems, category.color, `${path}.color`, "categorical");
    problems.definitionText(category.label, `${path}.label`);
    checkMarks(problems, category, path, geometry);
  });
  for (const key of ["value", "color"]) {
    problems.unique(
      categories.map((category) => category[key]),
      (index) => `style.color.categories[${index}].${key}`,
    );
  }
  const other = isObject(color.other) ? color.other : {};
  checkColorSlot(
    problems,
    other.color,
    "style.color.other.color",
    "categorical",
  );
  if (!isDefinitionText(other.label) || !isObject(color.other)) {
    problems.add(
      "style.color.other",
      "must have a label and a categorical color",
    );
  }
  checkMarks(problems, other, "style.color.other", geometry);
  return marksOf([...categories, other]);
}

function checkSteps(
  problems: Problems,
  color: Json,
  geometry: unknown,
  fields: FieldNames,
): ClassMarks | null {
  checkField(problems, color.field, fields);
  if (!problems.list(color.steps, "style.color.steps")) {
    return null;
  }
  const steps = color.steps.map((step) => (isObject(step) ? step : {}));
  steps.forEach((step, index) => {
    const path = `style.color.steps[${index}]`;
    checkColorSlot(problems, step.color, `${path}.color`, "ordinal");
    problems.definitionText(step.label, `${path}.label`);
    checkMarks(problems, step, path, geometry);
  });
  const ascending = steps.every(
    (step, index) =>
      typeof step.min === "number" &&
      (index === 0 || (steps[index - 1]?.min as number) < step.min),
  );
  if (!ascending) {
    problems.add("style.color.steps", "minimums must be ascending numbers");
  }
  return marksOf(steps);
}

/** Checks one per-class list of marks against the ramp's length. */
function checkMarkList(
  problems: Problems,
  color: Json,
  key: "patterns" | "dashes" | "widths",
  length: number,
  geometry: unknown,
): void {
  const value = color[key];
  if (value === undefined) {
    return;
  }
  const path = `style.color.${key}`;
  if (!Array.isArray(value) || value.length !== length) {
    problems.add(path, "must have one entry for each class of the ramp");
    return;
  }
  value.forEach((item, index) => {
    const itemPath = `${path}[${index}]`;
    if (key === "patterns") {
      checkPattern(problems, item, itemPath, geometry);
    } else if (key === "dashes") {
      checkDash(problems, item, itemPath);
    } else if (!isWidth(item)) {
      problems.add(
        itemPath,
        `must be from ${MIN_WIDTH} to ${MAX_WIDTH} pixels`,
      );
    }
  });
}

function checkIntervals(
  problems: Problems,
  color: Json,
  geometry: unknown,
  fields: FieldNames,
): ClassMarks | null {
  checkField(problems, color.field, fields);
  const { min, max } = color;
  if (typeof min !== "number" || typeof max !== "number") {
    problems.add("style.color", "min and max must be numbers");
  } else if (!(min < max)) {
    problems.add("style.color", "min must be below max");
  }
  if (color.unit !== undefined && layerTextSource(color.unit, true) === null) {
    problems.add("style.color.unit", "must be text");
  }
  const ramp = list(color.ramp);
  if (ramp.length < MIN_CLASSES || ramp.length > MAX_CLASSES) {
    problems.add(
      "style.color.ramp",
      `must have ${MIN_CLASSES} to ${MAX_CLASSES} classes`,
    );
    return null;
  }
  ramp.forEach((slot, index) => {
    checkColorSlot(problems, slot, `style.color.ramp[${index}]`, "ordinal");
  });
  for (const key of ["patterns", "dashes", "widths"] as const) {
    checkMarkList(problems, color, key, ramp.length, geometry);
  }
  return {
    patterns: ramp.map((_, index) => list(color.patterns)[index] ?? "solid"),
    dashes: ramp.map((_, index) => list(color.dashes)[index] ?? "solid"),
    widths: ramp.map((_, index) => list(color.widths)[index] ?? null),
  };
}

/** Whether a label template shows the field the color rule reads. */
function labelNames(label: unknown, field: unknown): boolean {
  if (!isObject(label)) {
    return false;
  }
  const source = layerTextSource(label.template);
  return (
    source !== null && parseTemplate(source).some((item) => item.name === field)
  );
}

/**
 * Checks a polygon or line style: its geometry, widths, dashes and label,
 * and its color rule. Color is never the only signal: a rule with several
 * classes needs a pattern, a width or a dash that is different in every
 * class, or a label that names the field the color reads.
 */
export function checkShapeStyle(
  problems: Problems,
  style: Json,
  fields: FieldNames,
  options: ValidationOptions,
): void {
  const { geometry } = style;
  if (geometry !== "area" && geometry !== "line") {
    problems.add("style.geometry", "must be area or line");
  }
  const { fillOpacity } = style;
  if (
    fillOpacity !== undefined &&
    (typeof fillOpacity !== "number" || fillOpacity < 0.1 || fillOpacity > 1)
  ) {
    problems.add("style.fillOpacity", "must be from 0.1 to 1");
  }
  checkWidth(problems, style.width, "style.width");
  checkDash(problems, style.dash, "style.dash");
  if (
    style.label !== undefined &&
    problems.object(style.label, "style.label")
  ) {
    if (fields === null) {
      // The engine reads one property from each feature in a tile.
      if (
        typeof style.label.template !== "string" ||
        !/^\{[A-Za-z0-9_-]+\}$/.test(style.label.template)
      ) {
        problems.add(
          "style.label.template",
          "must be a single tile property such as {name}",
        );
      }
    } else {
      checkTemplate(
        problems,
        style.label.template,
        "style.label.template",
        fields,
        options,
      );
    }
    const { minZoom } = style.label;
    if (
      minZoom !== undefined &&
      (typeof minZoom !== "number" || minZoom < 0 || minZoom > MAX_LABEL_ZOOM)
    ) {
      problems.add(
        "style.label.minZoom",
        `must be from 0 to ${MAX_LABEL_ZOOM}`,
      );
    }
  }

  const color = style.color;
  if (!problems.object(color, "style.color")) {
    return;
  }
  let marks: ClassMarks | null = null;
  switch (color.kind) {
    case "fixed":
      checkColorSlot(problems, color.color, "style.color.color");
      problems.definitionText(color.label, "style.color.label");
      checkMarks(problems, color, "style.color", geometry);
      return;
    case "category":
      marks = checkCategories(problems, color, geometry, fields);
      break;
    case "steps":
      marks = checkSteps(problems, color, geometry, fields);
      break;
    case "intervals":
      marks = checkIntervals(problems, color, geometry, fields);
      break;
    default:
      problems.add(
        "style.color.kind",
        "must be fixed, category, steps or intervals",
      );
      return;
  }
  if (
    marks &&
    !allDistinct(marks.patterns) &&
    !allDistinct(marks.dashes) &&
    !allDistinct(marks.widths) &&
    !labelNames(style.label, color.field)
  ) {
    problems.add(
      "style.color",
      "color must not be the only signal: give every class its own pattern, width or dash, or add a label that names the field",
    );
  }
}
