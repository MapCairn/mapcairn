// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { DecoderRegistry } from "./decoders";
import type { FormatterRegistry } from "./formatters";
import { isCategoricalSlot, isOrdinalSlot, isPaletteSlot } from "./palette";
import { parseTemplate, QUERY_BOX, QUERY_PLACEHOLDERS } from "./template";

/**
 * What validation checks names against.
 */
export interface ValidationOptions {
  /** The decoders a definition may name. */
  readonly decoders: DecoderRegistry;
  /** The formatters a definition's templates may name. */
  readonly formatters: FormatterRegistry;
  /**
   * The placeholders the map adapter fills in a tile URL, which a tile layer
   * may use and no control or variable may share. Read it from
   * `MapAdapter.urlPlaceholders`.
   */
  readonly urlPlaceholders: readonly string[];
}

/** An untrusted JSON object, read field by field. */
export type Json = Readonly<Record<string, unknown>>;

/** Ids: lowercase letters, digits and hyphens, starting with a letter. */
export const ID = /^[a-z][a-z0-9-]*$/;
/** Segmented option values. */
export const OPTION_VALUE = /^[a-z0-9._-]+$/;
/** The shapes a point marker can take. */
export const SHAPES = ["circle", "square", "triangle", "diamond"];
/** The largest marker radius in pixels. */
export const MAX_RADIUS = 24;

/** Whether a value is one a category can match: text or a finite number. */
export function isCategoryValue(value: unknown): value is string | number {
  return typeof value === "string" || Number.isFinite(value);
}

/** Whether a value is a plain object. */
export function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Whether a value is text with something in it. */
export function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * Whether a value is a definition's reader-facing words: non-empty text, or a
 * host-keyed text with a non-empty key and non-empty source text. Other
 * properties on a host-keyed text are ignored, so a later additive field does
 * not make an existing definition invalid.
 */
export function isDefinitionText(value: unknown): boolean {
  return (
    isText(value) ||
    (isObject(value) && isText(value.key) && isText(value.text))
  );
}

/** Whether a value is an `https` URL. */
export function isHttpsUrl(value: unknown): boolean {
  return (
    typeof value === "string" &&
    URL.canParse(value) &&
    new URL(value).protocol === "https:"
  );
}

/** Whether a value is an `https` origin with no path. */
export function isHttpsOrigin(value: unknown): boolean {
  return isHttpsUrl(value) && new URL(value as string).origin === value;
}

/** A value as a list, or an empty one. */
export function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Collects problems as `path: message` lines. */
export class Problems {
  readonly lines: string[] = [];

  add(path: string, message: string): void {
    this.lines.push(`${path}: ${message}`);
  }

  text(value: unknown, path: string): void {
    if (!isText(value)) {
      this.add(path, "must be non-empty text");
    }
  }

  /** Reports `value` unless it is a definition's words: text or a host-keyed text. */
  definitionText(value: unknown, path: string): void {
    if (!isDefinitionText(value)) {
      this.add(
        path,
        isObject(value)
          ? "must be non-empty text, or an object with a non-empty key and text"
          : "must be non-empty text",
      );
    }
  }

  list(value: unknown, path: string, allowEmpty = false): value is unknown[] {
    if (!Array.isArray(value) || (!allowEmpty && value.length === 0)) {
      this.add(
        path,
        allowEmpty ? "must be a list" : "must be a non-empty list",
      );
      return false;
    }
    return true;
  }

  object(value: unknown, path: string): value is Json {
    if (!isObject(value)) {
      this.add(path, "must be an object");
      return false;
    }
    return true;
  }

  unique(values: readonly unknown[], path: (index: number) => string): void {
    const seen = new Set<unknown>();
    values.forEach((value, index) => {
      if (seen.has(value)) {
        this.add(path(index), `duplicate ${String(value)}`);
      }
      seen.add(value);
    });
  }
}

/** What a URL template may use beyond control values and derived variables. */
export interface UrlAllowances {
  /**
   * The placeholders the map adapter fills, which a tile URL may use. A URL
   * the engine does not request, such as a feed or an identify URL, passes
   * none, so its `{x}` and `{y}` are ordinary variables or refused.
   */
  readonly engine?: readonly string[];
  /** A query layer's box and limit; all four box edges are then required. */
  readonly query?: boolean;
}

/** Whether a placeholder in a URL has a control, a variable or an allowance behind it. */
function placeholderProblem(
  name: string,
  known: readonly string[],
  allow: UrlAllowances,
): string | null {
  if (QUERY_PLACEHOLDERS.includes(name)) {
    return allow.query === true ? null : `{${name}} has no control or variable`;
  }
  if (allow.engine?.includes(name)) {
    return known.includes(name)
      ? `{${name}} is filled by the map adapter, so no control or variable may use that id`
      : null;
  }
  return known.includes(name) ? null : `{${name}} has no control or variable`;
}

/** Checks a URL template: https, and every placeholder known. */
export function checkUrl(
  problems: Problems,
  url: unknown,
  path: string,
  known: readonly string[],
  allow: UrlAllowances = {},
): void {
  if (!isText(url) || !isHttpsUrl(url.replace(/[{}]/g, ""))) {
    problems.add(path, "must be an https URL template");
    return;
  }
  const names = parseTemplate(url).map((placeholder) => placeholder.name);
  for (const name of names) {
    const problem = placeholderProblem(name, known, allow);
    if (problem !== null) {
      problems.add(path, problem);
    }
  }
  if (allow.query) {
    for (const edge of QUERY_BOX) {
      if (!names.includes(edge)) {
        problems.add(path, `a query URL must use {${edge}}`);
      }
    }
  }
}

/** Checks the field map at `path` and returns the decoded field names. */
export function checkFields(
  problems: Problems,
  value: unknown,
  path: string,
): string[] {
  if (!problems.object(value, path)) {
    return [];
  }
  const fields = Object.keys(value);
  for (const required of ["id", "title"]) {
    if (!fields.includes(required)) {
      problems.add(`${path}.${required}`, "is required");
    }
  }
  for (const [name, fieldPath] of Object.entries(value)) {
    if (!isText(fieldPath)) {
      problems.add(`${path}.${name}`, "must be a dotted path");
    }
  }
  return fields;
}

/** Checks that `name` is a registered decoder. */
export function checkDecoder(
  problems: Problems,
  name: unknown,
  path: string,
  options: ValidationOptions,
): void {
  if (!options.decoders.has(name as string)) {
    problems.add(path, "is not a registered decoder");
  }
}

/** Reads the source of a valid literal or keyed layer text value. */
export function layerTextSource(
  value: unknown,
  allowEmpty = false,
): string | null {
  if (typeof value === "string") {
    return allowEmpty || isText(value) ? value : null;
  }
  if (
    !isObject(value) ||
    !Object.hasOwn(value, "key") ||
    !Object.hasOwn(value, "text") ||
    !isText(value.key) ||
    typeof value.text !== "string" ||
    (!allowEmpty && !isText(value.text))
  ) {
    return null;
  }
  return value.text;
}

/** Checks a card or list template against the decoded fields and formatters. */
export function checkTemplate(
  problems: Problems,
  template: unknown,
  path: string,
  fields: readonly string[],
  options: ValidationOptions,
): void {
  const source = layerTextSource(template);
  if (source === null) {
    problems.add(path, "must be non-empty text");
    return;
  }
  for (const { name, formatter } of parseTemplate(source)) {
    if (!fields.includes(name)) {
      problems.add(path, `{${name}} is not a field`);
    }
    if (formatter && !options.formatters.has(formatter)) {
      problems.add(path, `formatter ${formatter} is not registered`);
    }
  }
}

/** Checks a card at `path` against the decoded fields and formatters. */
export function checkCard(
  problems: Problems,
  card: unknown,
  path: string,
  fields: readonly string[],
  options: ValidationOptions,
): void {
  if (!problems.object(card, path)) {
    return;
  }
  checkTemplate(problems, card.title, `${path}.title`, fields, options);
  if (problems.list(card.lines, `${path}.lines`, true)) {
    card.lines.forEach((line, index) => {
      checkTemplate(problems, line, `${path}.lines[${index}]`, fields, options);
    });
  }
  const link = card.link;
  if (
    link !== undefined &&
    (!isObject(link) ||
      !fields.includes(link.field as string) ||
      !isDefinitionText(link.label))
  ) {
    problems.add(`${path}.link`, "must name a field and have a label");
  }
}

/** Checks a palette color name, optionally of one kind of color. */
export function checkColorSlot(
  problems: Problems,
  value: unknown,
  path: string,
  kind?: "categorical" | "ordinal",
): void {
  if (!isPaletteSlot(value)) {
    problems.add(path, "must name a palette color");
  } else if (kind === "ordinal" && !isOrdinalSlot(value)) {
    problems.add(path, "use an ordinal color for ordered steps");
  } else if (kind === "categorical" && !isCategoricalSlot(value)) {
    problems.add(path, "use a categorical color for categories");
  }
}
