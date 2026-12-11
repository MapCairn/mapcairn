// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createLanguageCatalogue,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  type LanguageCatalogue,
  type LanguageOption,
  languageDirection,
  type MessageCatalogue,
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
 * one, from the tag), for the catalogue to decide whether to isolate the text
 * it substitutes into a sentence.
 */
function directionOf(tag: string): "ltr" | "rtl" {
  return languageDirection(tag, OFFERED_LANGUAGE_OPTIONS);
}

/** The default language's messages, already in the bundle. */
export const ENGLISH = createMessageCatalogue(
  DEFAULT_LANGUAGE,
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
  { direction: directionOf(DEFAULT_LANGUAGE) },
);

/**
 * Loads one language's messages.
 * @throws When the host has no messages for `tag`.
 */
export function loadLanguage(tag: string): MessageCatalogue {
  if (tag === DEFAULT_LANGUAGE) {
    return ENGLISH;
  }
  throw new Error(`The host has no messages for "${tag}".`);
}

/** The catalogue the reference host passes as `Services.languages`. */
export const HOST_LANGUAGE_CATALOGUE: LanguageCatalogue =
  createLanguageCatalogue(OFFERED_LANGUAGES, DEFAULT_LANGUAGE, loadLanguage);
