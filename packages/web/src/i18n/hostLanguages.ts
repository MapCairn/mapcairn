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
  type MessageKey,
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

/** What the host adds to a language's messages: its own text and its translations of templates and definition text. */
interface HostLanguageText {
  readonly messages: Readonly<Record<MessageKey, string>>;
  readonly layerTemplates: Readonly<Record<string, string>>;
  readonly definitionTexts: Readonly<Record<string, string>>;
}

/**
 * How to get each language other than English: the modules of its text, each
 * imported when the language is first chosen, so no visitor downloads a
 * language they do not use. A language is a row here, not a branch below.
 */
const HOST_LANGUAGES: Readonly<
  Record<string, () => Promise<HostLanguageText>>
> = {
  af: async () => {
    const [{ AF_CATALOGUE }, { AF_LAYER_TEMPLATES }, { AF_DEFINITION_TEXTS }] =
      await Promise.all([
        import("./afCatalogue"),
        import("./afLayerTemplates"),
        import("./afDefinitionTexts"),
      ]);
    return {
      messages: AF_CATALOGUE,
      layerTemplates: AF_LAYER_TEMPLATES,
      definitionTexts: AF_DEFINITION_TEXTS,
    };
  },
};

/** Builds a language's catalogue from the host's text for it. */
async function catalogueOf(
  tag: string,
  load: () => Promise<HostLanguageText>,
): Promise<MessageCatalogue> {
  const { messages, layerTemplates, definitionTexts } = await load();
  return createMessageCatalogue(tag, messages, EN_GB_CATALOGUE, {
    layerTemplates,
    definitionTexts,
    direction: directionOf(tag),
  });
}

/**
 * Loads one language's messages.
 * @throws When the host has no messages for `tag`.
 */
export function loadLanguage(
  tag: string,
): MessageCatalogue | Promise<MessageCatalogue> {
  if (tag === DEFAULT_LANGUAGE) {
    return ENGLISH;
  }
  const load = HOST_LANGUAGES[tag];
  if (load === undefined) {
    throw new Error(`The host has no messages for "${tag}".`);
  }
  return catalogueOf(tag, load);
}

/** The catalogue the reference host passes as `Services.languages`. */
export const HOST_LANGUAGE_CATALOGUE: LanguageCatalogue =
  createLanguageCatalogue(OFFERED_LANGUAGES, DEFAULT_LANGUAGE, loadLanguage);
