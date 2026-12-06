// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createLanguageCatalogue,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  type HostMessageKey,
  type LanguageCatalogue,
  type LanguageOption,
  type LanguagePack,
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

/** What the host loads for a language: the SDK's pack and the host's own text for it. */
interface HostLanguageText {
  readonly pack: LanguagePack;
  readonly hostMessages: Readonly<Record<HostMessageKey, string>>;
  readonly layerTemplates: Readonly<Record<string, string>>;
  readonly definitionTexts: Readonly<Record<string, string>>;
}

/**
 * How to get each language other than English: the modules of its text, each
 * imported when the language is first chosen, so no visitor downloads a
 * language they do not use. A language is a row here, not a branch below.
 */
const HOST_LANGUAGES: ReadonlyMap<string, () => Promise<HostLanguageText>> =
  new Map([
    [
      "af",
      async () => {
        const [
          { AFRIKAANS },
          { AF_HOST_MESSAGES },
          { AF_LAYER_TEMPLATES },
          { AF_DEFINITION_TEXTS },
        ] = await Promise.all([
          import("@mapcairn/core/languages/af"),
          import("./afHost"),
          import("./afLayerTemplates"),
          import("./afDefinitionTexts"),
        ]);
        return {
          pack: AFRIKAANS,
          hostMessages: AF_HOST_MESSAGES,
          layerTemplates: AF_LAYER_TEMPLATES,
          definitionTexts: AF_DEFINITION_TEXTS,
        };
      },
    ],
  ]);

/** Builds a language's catalogue from its pack and the host's text for it. */
async function catalogueOf(
  tag: string,
  load: () => Promise<HostLanguageText>,
): Promise<MessageCatalogue> {
  const { pack, hostMessages, layerTemplates, definitionTexts } = await load();
  return createMessageCatalogue(
    tag,
    { ...pack.messages, ...hostMessages },
    EN_GB_CATALOGUE,
    { layerTemplates, definitionTexts, direction: directionOf(tag) },
  );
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
  const load = HOST_LANGUAGES.get(tag);
  if (load === undefined) {
    throw new Error(`The host has no messages for "${tag}".`);
  }
  return catalogueOf(tag, load);
}

/** The catalogue the reference host passes as `Services.languages`. */
export const HOST_LANGUAGE_CATALOGUE: LanguageCatalogue =
  createLanguageCatalogue(OFFERED_LANGUAGES, DEFAULT_LANGUAGE, loadLanguage);
