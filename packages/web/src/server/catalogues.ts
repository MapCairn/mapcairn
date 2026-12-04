// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import {
  DEFAULT_LANGUAGE,
  loadLanguage,
  OFFERED_LANGUAGE_TAGS,
} from "../i18n/hostLanguages";

/**
 * The host's languages as the server writes them into a page: the default one
 * the page shows, and every other offered language, for the browser to show
 * when the visitor's device wants it.
 */
export interface OfferedCatalogues {
  readonly main: MessageCatalogue;
  readonly alternatives: readonly MessageCatalogue[];
}

/** Loads every offered language and splits off the default one. */
async function loadOffered(): Promise<OfferedCatalogues> {
  const catalogues = await Promise.all(OFFERED_LANGUAGE_TAGS.map(loadLanguage));
  const main = catalogues.find(({ language }) => language === DEFAULT_LANGUAGE);
  if (main === undefined) {
    throw new Error(`The host has no messages for "${DEFAULT_LANGUAGE}".`);
  }
  return {
    main,
    alternatives: catalogues.filter(
      ({ language }) => language !== DEFAULT_LANGUAGE,
    ),
  };
}

/** The first load, kept so a Worker instance loads the languages once. */
let loaded: Promise<OfferedCatalogues> | undefined;

/**
 * The offered languages' messages, loaded on first use and shared by every
 * request after. A failed load is not kept, so the next request tries again.
 */
export function offeredCatalogues(): Promise<OfferedCatalogues> {
  loaded ??= loadOffered().catch((error: unknown) => {
    loaded = undefined;
    throw error;
  });
  return loaded;
}
