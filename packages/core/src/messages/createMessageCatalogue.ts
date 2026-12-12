// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { formatDay, formatLocale, formatNumber } from "../format/format";
import type { MessageCatalogue, MessageKey } from "../ports/messages";
import { EN_GB_CATALOGUE } from "./en-GB";
import { isolate } from "./isolate";
import { languageDirection } from "./languageDirection";
import { pluralFormsOf } from "./pluralForms";

/** Optional controls for host translations and the fallback record. */
export interface CreateMessageCatalogueOptions {
  /**
   * Text for a key the catalogue leaves out, in the language of
   * `fallbackLanguage`. It may hold only some keys: one it lacks resolves to
   * the SDK's English text, so a key added in a later release needs no update
   * here. Left out, every missing key resolves to the SDK's English text.
   */
  readonly fallback?: Readonly<Partial<Record<MessageKey, string>>>;
  /** Translations for host-keyed layer templates, units and labels. */
  readonly layerTemplates?: Readonly<Record<string, string>>;
  /** Translations for host-keyed definition text (`HostText`), by key. */
  readonly definitionTexts?: Readonly<Record<string, string>>;
  /**
   * BCP 47 tag of the `fallback` record's language. Defaults to `en-GB`. The
   * SDK's own English text is always read as `en-GB`.
   */
  readonly fallbackLanguage?: string;
  /**
   * An `Intl` numbering system such as "latn", to write numbers and days in
   * instead of the language's own digits. Left out, they follow the
   * language's `Intl` defaults. A malformed value (it must be 3 to 8
   * letters or digits, such as "latn") is ignored with one `console.warn`.
   */
  readonly numberingSystem?: string;
  /**
   * The reading direction of the language, for a host that sets it apart from
   * what `Intl` infers from the tag (the `direction` of its `LanguageOption`).
   * Left out, it comes from `languageDirection(language)`. It decides the
   * default of `isolateParameters`.
   */
  readonly direction?: "ltr" | "rtl";
  /**
   * Whether to wrap each text parameter, and each item of a list, in a Unicode
   * first-strong isolate, so a place name, a coordinate or a distance cannot
   * reorder the sentence around it. `list` isolates its items too. Left out,
   * it is on when `direction` (or, without it, the language) reads right to
   * left and off otherwise, which keeps every string plain. The marks are
   * invisible and sit in the text a catalogue returns, so copy a value from
   * its source, not from a message, and strip them (U+2066 to U+2069) from the
   * text before an exact-name assertion in a host's tests.
   */
  readonly isolateParameters?: boolean;
}

/** A record of text by key that may leave keys out. */
type FallbackRecord = Readonly<Partial<Record<MessageKey, string>>>;

/** Matches a `{name}` placeholder in a catalogue string. */
const PLACEHOLDER = /\{(\w+)\}/g;

/**
 * Substitutes every `{name}` placeholder in `template` from `params`. A
 * number and a `Date` are formatted for `locale`, the language with its
 * numbering system; a list of strings is formatted for `language`. Text and
 * list items are isolated when `isolating`. A placeholder with no value is
 * left as written.
 */
function substitute(
  template: string,
  params: Readonly<Record<string, unknown>>,
  language: string,
  locale: string,
  isolating: boolean,
): string {
  const wrap = isolating ? isolate : (text: string) => text;
  return template.replace(PLACEHOLDER, (whole, name: string) => {
    const value = Object.hasOwn(params, name) ? params[name] : undefined;
    if (value === undefined) {
      return whole;
    }
    if (typeof value === "number") {
      return formatNumber(value, locale);
    }
    if (value instanceof Date) {
      return formatDay(value, locale);
    }
    if (Array.isArray(value)) {
      return new Intl.ListFormat(language, { type: "conjunction" }).format(
        value.map((item) => wrap(String(item))),
      );
    }
    return wrap(String(value));
  });
}

/**
 * Selects the form of `template` for `count`'s plural category in
 * `language`, falling back to its "other" form. A plain template is used
 * regardless of count.
 */
function selectPluralForm(
  template: string,
  language: string,
  count: number,
): string {
  const forms = pluralFormsOf(template);
  if (!forms) {
    return template;
  }
  const category = new Intl.PluralRules(language).select(count);
  return forms.get(category) ?? forms.get("other") ?? template;
}

/**
 * `numberingSystem` when `Intl` accepts it for `language`; otherwise `undefined`,
 * with one warning, so a malformed value (too short, say "x") cannot make every
 * number throw. A well-formed system the runtime does not know is accepted by
 * `Intl` and falls back to the language's own digits.
 */
function usableNumberingSystem(
  language: string,
  numberingSystem: string | undefined,
): string | undefined {
  if (numberingSystem === undefined) {
    return undefined;
  }
  try {
    new Intl.Locale(language, { numberingSystem });
    return numberingSystem;
  } catch {
    console.warn(
      `MessageCatalogue: "${numberingSystem}" is not a valid numbering system for "${language}"; using the language's own digits.`,
    );
    return undefined;
  }
}

/** The language of the SDK's own English text, `EN_GB_CATALOGUE`. */
const SDK_LANGUAGE = "en-GB";

/**
 * Whether the third argument is a fallback record and not an options bag.
 * Every `MessageKey` contains a dot and no option name does, so one dotted key
 * marks a record. A fourth argument also marks it positional (see the caller).
 */
function isFallbackRecord(
  value: CreateMessageCatalogueOptions | FallbackRecord,
): value is FallbackRecord {
  return Object.keys(value).some((key) => key.includes("."));
}

/** The fallback record and the options, read from the third and fourth arguments. */
function readArguments(
  third: CreateMessageCatalogueOptions | FallbackRecord,
  fourth: CreateMessageCatalogueOptions | undefined,
): {
  readonly options: CreateMessageCatalogueOptions;
  readonly fallback: FallbackRecord | undefined;
} {
  if (fourth !== undefined || isFallbackRecord(third)) {
    return { options: fourth ?? {}, fallback: third as FallbackRecord };
  }
  return { options: third, fallback: third.fallback };
}

/**
 * Builds the dependency-free default {@link MessageCatalogue}: a plain
 * `Record<MessageKey, string>` of resolved text (partial, for a translation
 * in progress), formatted with `Intl.PluralRules` and `Intl.ListFormat`. A key
 * missing from `catalogue` falls back to `options.fallback`, using its
 * language for plural selection and warning once per missing key for this
 * instance; a key missing from both resolves to the SDK's English text.
 * Substitutions continue to use the active `language`.
 */
export function createMessageCatalogue(
  language: string,
  catalogue: Readonly<Partial<Record<MessageKey, string>>>,
  options?: CreateMessageCatalogueOptions,
): MessageCatalogue;
/**
 * The positional form, which keeps working: `fallback` may hold only some
 * keys. New code passes `fallback` in the options bag instead, as in
 * `createMessageCatalogue(language, catalogue, { fallback })`.
 */
export function createMessageCatalogue(
  language: string,
  catalogue: Readonly<Partial<Record<MessageKey, string>>>,
  fallback: Readonly<Partial<Record<MessageKey, string>>>,
  options?: CreateMessageCatalogueOptions,
): MessageCatalogue;
export function createMessageCatalogue(
  language: string,
  catalogue: Readonly<Partial<Record<MessageKey, string>>>,
  third: CreateMessageCatalogueOptions | FallbackRecord = {},
  fourth?: CreateMessageCatalogueOptions,
): MessageCatalogue {
  const { options, fallback } = readArguments(third, fourth);
  const warned = new Set<MessageKey>();
  const fallbackLanguage = options.fallbackLanguage ?? SDK_LANGUAGE;
  const numberingSystem = usableNumberingSystem(
    language,
    options.numberingSystem,
  );
  const locale = formatLocale({ language, numberingSystem });
  const isolating =
    options.isolateParameters ??
    (options.direction ?? languageDirection(language)) === "rtl";
  const wrap = isolating ? isolate : (text: string) => text;

  function resolve(key: MessageKey): {
    readonly template: string;
    readonly language: string;
  } {
    const value = catalogue[key];
    if (value !== undefined) {
      return { template: value, language };
    }
    const own = fallback?.[key];
    const resolved =
      own === undefined
        ? { template: EN_GB_CATALOGUE[key], language: SDK_LANGUAGE }
        : { template: own, language: fallbackLanguage };
    if (!warned.has(key)) {
      warned.add(key);
      console.warn(
        `MessageCatalogue: "${language}" has no value for "${key}"; falling back to "${resolved.language}".`,
      );
    }
    return resolved;
  }

  return {
    language,
    ...(numberingSystem === undefined ? {} : { numberingSystem }),
    ...(options.layerTemplates
      ? { layerTemplates: options.layerTemplates }
      : {}),
    ...(options.definitionTexts
      ? { definitionTexts: options.definitionTexts }
      : {}),
    t(key, params) {
      return substitute(
        resolve(key).template,
        params,
        language,
        locale,
        isolating,
      );
    },
    plural(key, params) {
      const { count } = params;
      const resolved = resolve(key);
      const form = selectPluralForm(
        resolved.template,
        resolved.language,
        count,
      );
      return substitute(form, params, language, locale, isolating);
    },
    list(items, type = "conjunction") {
      return new Intl.ListFormat(language, { type }).format(items.map(wrap));
    },
  };
}
