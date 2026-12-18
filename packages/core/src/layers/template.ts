// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FieldValue } from "../ports/layers";
import type { MessageCatalogue } from "../ports/messages";
import type { FormatContext, FormatterRegistry } from "./formatters";

/**
 * The four edges of the box a query layer's URL asks for.
 *
 * @internal
 */
export const QUERY_BOX: readonly string[] = ["west", "south", "east", "north"];

/**
 * Placeholders only a query layer's URL may use: the box and `limit`. They
 * are filled from the view, so no control stands behind them.
 *
 * @internal
 */
export const QUERY_PLACEHOLDERS: readonly string[] = [...QUERY_BOX, "limit"];

/**
 * One `{name}` or `{name|formatter}` in a template.
 *
 * @internal
 */
export interface TemplatePlaceholder {
  /** The decoded field to read. */
  readonly name: string;
  /** The name of the registered formatter to run the value through, when there is one. */
  readonly formatter?: string;
}

/**
 * A host-defined translation key and its source text for a layer template.
 */
export interface KeyedLayerText {
  /** The key the text is looked up by. */
  readonly key: string;
  /** The text, as the layer's definition wrote it. */
  readonly text: string;
}

/** A literal layer template or a host-keyed template with source text. */
export type LayerTemplate = string | KeyedLayerText;

const PLACEHOLDER = /\{([a-zA-Z0-9_-]+)(?:\|([a-zA-Z0-9_-]+))?\}/g;
const warnedInvalidLayerTemplates = new WeakMap<
  MessageCatalogue,
  Set<string>
>();

/**
 * Lists a template's placeholders, in order.
 *
 * @internal
 */
export function parseTemplate(template: string): TemplatePlaceholder[] {
  return [...template.matchAll(PLACEHOLDER)].map(([, name, formatter]) =>
    formatter ? { name: name as string, formatter } : { name: name as string },
  );
}

function placeholderSignature(template: string): string[] {
  return parseTemplate(template)
    .map(({ name, formatter }) => `${name}|${formatter ?? ""}`)
    .sort();
}

function placeholdersMatch(source: string, translation: string): boolean {
  const expected = placeholderSignature(source);
  const actual = placeholderSignature(translation);
  return (
    expected.length === actual.length &&
    expected.every((placeholder, index) => placeholder === actual[index])
  );
}

function warnInvalidLayerTemplate(
  catalogue: MessageCatalogue,
  key: string,
): void {
  let warned = warnedInvalidLayerTemplates.get(catalogue);
  if (!warned) {
    warned = new Set();
    warnedInvalidLayerTemplates.set(catalogue, warned);
  }
  if (warned.has(key)) {
    return;
  }
  warned.add(key);
  console.warn(
    `MessageCatalogue: "${catalogue.language}" has an invalid layer template translation for "${key}"; falling back to source text.`,
  );
}

/**
 * Resolves host-keyed layer text. Missing entries and unchanged, non-blank
 * source-language entries return the source without warning. A supplied blank
 * or mismatched translation warns once per key and falls back to the source.
 */
export function resolveLayerTemplate(
  template: LayerTemplate,
  catalogue: MessageCatalogue,
): string {
  if (typeof template === "string") {
    return template;
  }
  const translations = catalogue.layerTemplates;
  if (!translations || !Object.hasOwn(translations, template.key)) {
    return template.text;
  }
  const translation = translations[template.key];
  if (
    typeof translation !== "string" ||
    translation.trim() === "" ||
    !placeholdersMatch(template.text, translation)
  ) {
    warnInvalidLayerTemplate(catalogue, template.key);
    return template.text;
  }
  return translation;
}

/**
 * Fills a URL template from string values, encoding each one. Every
 * placeholder needs a value, which is how a request this library makes itself
 * (a feed, a query or an identify URL) stays free of the adapter's placeholders.
 *
 * @throws When a variable has no value: a definition that passed validation
 *   never does this, so it is a programming error, not a runtime condition.
 *
 * @internal
 */
export function fillUrlTemplate(
  template: string,
  values: Readonly<Record<string, string>>,
): string {
  return template.replace(PLACEHOLDER, (_whole, name: string) => {
    const value = Object.hasOwn(values, name) ? values[name] : undefined;
    if (value === undefined) {
      throw new Error(`The URL template has no value for {${name}}.`);
    }
    return encodeURIComponent(value);
  });
}

/**
 * Fills a tile URL template from string values, encoding each one, and leaves
 * every placeholder that has no value in place for the map engine, which fills
 * it per tile (the names `MapAdapter.urlPlaceholders` declares). Validation
 * has already refused a name that is neither a value nor the adapter's.
 *
 * @internal
 */
export function fillTileUrlTemplate(
  template: string,
  values: Readonly<Record<string, string>>,
): string {
  return template.replace(PLACEHOLDER, (whole, name: string) =>
    Object.hasOwn(values, name)
      ? encodeURIComponent(values[name] as string)
      : whole,
  );
}

/**
 * Fills a card or list template from a feature's fields, through the named
 * formatters. A field that is missing, null or unreadable by its formatter
 * becomes an empty string; when every field the template names is like that,
 * the result is null, so the caller can leave the line out. An unknown
 * formatter writes the value as plain text.
 *
 * @internal
 */
export function formatTemplate(
  template: LayerTemplate,
  fields: Readonly<Record<string, FieldValue>>,
  formatters: FormatterRegistry,
  context: FormatContext,
): string | null {
  let placeholders = 0;
  let filled = 0;
  const text = resolveLayerTemplate(template, context.catalogue).replace(
    PLACEHOLDER,
    (_whole, name: string, formatterName?: string) => {
      placeholders += 1;
      const value = Object.hasOwn(fields, name) ? (fields[name] ?? null) : null;
      if (value === null) {
        return "";
      }
      const formatter = formatterName
        ? formatters.get(formatterName)
        : undefined;
      const result = formatter ? formatter(value, context) : String(value);
      if (result === null) {
        return "";
      }
      filled += 1;
      return result;
    },
  );
  return placeholders > 0 && filled === 0 ? null : text;
}
