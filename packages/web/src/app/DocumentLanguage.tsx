// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type LanguageCatalogue,
  languageDirection,
  resolveLanguage,
} from "@mapcairn/core";
import { useEffect } from "react";

/** Props for {@link DocumentLanguage}. */
export interface DocumentLanguageProps {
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
}

/**
 * Keeps `<html lang dir>` on the selected language. While its catalogue loads,
 * the matching pre-paint language stays in place; a failed load returns to the
 * active catalogue's language. It renders nothing, and reads no store itself:
 * the tree that shows the page says what it speaks, so the page language
 * follows the store that page reads.
 */
export function DocumentLanguage({
  language,
  languages,
  choice,
  browserLanguages,
  failed,
}: DocumentLanguageProps) {
  const wanted =
    languages === undefined
      ? language
      : resolveLanguage(
          choice,
          languages.languages.map(({ tag }) => tag),
          browserLanguages,
          languages.defaultLanguage,
        );
  useEffect(() => {
    if (
      wanted !== language &&
      document.documentElement.lang === wanted &&
      failed !== wanted
    ) {
      return;
    }
    document.documentElement.lang = language;
    document.documentElement.dir = languageDirection(
      language,
      languages?.languages,
    );
  }, [language, languages, wanted, failed]);
  return null;
}
