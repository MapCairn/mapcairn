// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createLanguageCatalog,
  createMessageCatalog,
  EN_US_CATALOG,
  type LanguageCatalog,
  type LanguageOption,
  languageDirection,
  type MessageCatalog,
} from "@mapcairn/core";
import {
  DEFAULT_LANGUAGE,
  OFFERED_LANGUAGE_OPTIONS,
} from "./offeredLanguageOptions";

export {
  DEFAULT_LANGUAGE,
  OFFERED_LANGUAGE_TAGS,
} from "./offeredLanguageOptions";

declare const __MAPCAIRN_HOST_LANGUAGE_DIRECTIONS__: readonly ("ltr" | "rtl")[];

/**
 * The languages the reference host offers, in switcher order, each named in
 * its own language. The switcher shows only when more than one is listed,
 * and the pre-paint script sets `lang` only to a tag listed here.
 */
export const OFFERED_LANGUAGES: readonly LanguageOption[] =
  OFFERED_LANGUAGE_OPTIONS.map((option, index) => ({
    ...option,
    direction: __MAPCAIRN_HOST_LANGUAGE_DIRECTIONS__[index] ?? "ltr",
  }));

/**
 * The reading direction of an offered language, from its option (or, without
 * one, from the tag), for the catalog to decide whether to isolate the text
 * it substitutes into a sentence.
 */
function directionOf(tag: string): "ltr" | "rtl" {
  return languageDirection(tag, OFFERED_LANGUAGE_OPTIONS);
}

/** The default language's messages, already in the bundle. */
export const ENGLISH = createMessageCatalog(DEFAULT_LANGUAGE, EN_US_CATALOG, {
  direction: directionOf(DEFAULT_LANGUAGE),
});

/**
 * Loads one language's messages.
 * @throws When the host has no messages for `tag`.
 */
export function loadLanguage(tag: string): MessageCatalog {
  if (tag === DEFAULT_LANGUAGE) {
    return ENGLISH;
  }
  throw new Error(`The host has no messages for "${tag}".`);
}

/** The catalog the reference host passes as `Services.languages`. */
export const HOST_LANGUAGE_CATALOG: LanguageCatalog = createLanguageCatalog(
  OFFERED_LANGUAGES,
  DEFAULT_LANGUAGE,
  loadLanguage,
);
