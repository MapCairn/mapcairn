// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/** The most formatters held before the cache is emptied. */
const MAX_CACHED_FORMATTERS = 100;

const formatters = new Map<string, unknown>();

/**
 * The formatter for `kind`, `locale` and `options`, built by `create` the
 * first time and reused after. Constructing an `Intl` formatter costs far
 * more than using one, and a scale bar or readout formats on every redraw.
 * @remarks A host uses few locales and option sets, but one may pass a
 *   locale it did not validate, so the cache starts again when it holds more
 *   than {@link MAX_CACHED_FORMATTERS}.
 */
function cached<T>(
  kind: string,
  locale: string,
  options: object | undefined,
  create: () => T,
): T {
  const key = `${kind}|${locale}|${JSON.stringify(options)}`;
  if (formatters.has(key)) {
    return formatters.get(key) as T;
  }
  if (formatters.size >= MAX_CACHED_FORMATTERS) {
    formatters.clear();
  }
  const formatter = create();
  formatters.set(key, formatter);
  return formatter;
}

/** An `Intl.NumberFormat` for `locale` and `options`, built once. */
export function numberFormatter(
  locale: string,
  options?: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  return cached(
    "number",
    locale,
    options,
    () => new Intl.NumberFormat(locale, options),
  );
}

/** An `Intl.PluralRules` for `language`, built once. */
export function pluralRules(language: string): Intl.PluralRules {
  return cached(
    "plural",
    language,
    undefined,
    () => new Intl.PluralRules(language),
  );
}

/** An `Intl.ListFormat` writing "a, b and c" for `language`, built once. */
export function conjunctionFormatter(language: string): Intl.ListFormat {
  return cached(
    "list",
    language,
    undefined,
    () => new Intl.ListFormat(language, { type: "conjunction" }),
  );
}

/** An `Intl.DateTimeFormat` writing the UTC day in words for `locale`, built once. */
export function dayFormatter(locale: string): Intl.DateTimeFormat {
  return cached(
    "day",
    locale,
    undefined,
    () =>
      new Intl.DateTimeFormat(locale, {
        timeZone: "UTC",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
  );
}

/** An `Intl.DateTimeFormat` writing a short UTC date, such as "8 Nov 2026", for `locale`, built once. */
export function shortDateFormatter(locale: string): Intl.DateTimeFormat {
  return cached(
    "shortDate",
    locale,
    undefined,
    () =>
      new Intl.DateTimeFormat(locale, {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }),
  );
}

/** An `Intl.DateTimeFormat` writing the 24-hour UTC time, such as "14:05", for `locale`, built once. */
export function clockFormatter(locale: string): Intl.DateTimeFormat {
  return cached(
    "clock",
    locale,
    undefined,
    () =>
      new Intl.DateTimeFormat(locale, {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "UTC",
      }),
  );
}
