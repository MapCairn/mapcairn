// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type LanguageCatalogue,
  languageDirection,
  resolveLanguage,
} from "@mapcairn/core";

/** What the document's `lang` and `dir` are worked out from. */
export interface DocumentLanguageInputs {
  /** The language the interface speaks now. */
  readonly language: string;
  /** The languages the host offers, or `undefined` when it offers none to choose between. */
  readonly languages: LanguageCatalogue | undefined;
  /** The tag the person chose, or `null` to follow the browser's languages. */
  readonly choice: string | null;
  /** The browser's languages, most preferred first. */
  readonly browserLanguages: readonly string[];
  /** The tag whose messages could not be loaded, or `null` when no load has failed. */
  readonly failed: string | null;
  /** The `lang` the document has now. */
  readonly current: string;
}

/** The `lang` and `dir` a document should have. */
export interface DocumentLanguage {
  readonly lang: string;
  readonly dir: "ltr" | "rtl";
}

/**
 * The `lang` and `dir` the document should have to follow the language the
 * interface speaks, or `undefined` to leave them alone.
 *
 * @remarks While the language the person wants is still loading, the
 *   pre-paint script's `lang` (already the wanted one) stays, so the page does
 *   not flip to English and back; a failed load returns to the language in use.
 */
export function documentLanguageFor({
  language,
  languages,
  choice,
  browserLanguages,
  failed,
  current,
}: DocumentLanguageInputs): DocumentLanguage | undefined {
  const wanted =
    languages === undefined
      ? language
      : resolveLanguage(
          choice,
          languages.languages.map(({ tag }) => tag),
          browserLanguages,
          languages.defaultLanguage,
        );
  if (wanted !== language && current === wanted && failed !== wanted) {
    return undefined;
  }
  return {
    lang: language,
    dir: languageDirection(language, languages?.languages),
  };
}
