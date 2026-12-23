// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageCatalog } from "@mapcairn/core";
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
export interface OfferedCatalogs {
  readonly main: MessageCatalog;
  readonly alternatives: readonly MessageCatalog[];
}

/** Loads every offered language and splits off the default one. */
async function loadOffered(): Promise<OfferedCatalogs> {
  const catalogs = await Promise.all(OFFERED_LANGUAGE_TAGS.map(loadLanguage));
  const main = catalogs.find(({ language }) => language === DEFAULT_LANGUAGE);
  if (main === undefined) {
    throw new Error(`The host has no messages for "${DEFAULT_LANGUAGE}".`);
  }
  return {
    main,
    alternatives: catalogs.filter(
      ({ language }) => language !== DEFAULT_LANGUAGE,
    ),
  };
}

/** The first load, kept so a Worker instance loads the languages once. */
let loaded: Promise<OfferedCatalogs> | undefined;

/**
 * The offered languages' messages, loaded on first use and shared by every
 * request after. A failed load is not kept, so the next request tries again.
 */
export function offeredCatalogs(): Promise<OfferedCatalogs> {
  loaded ??= loadOffered().catch((error: unknown) => {
    loaded = undefined;
    throw error;
  });
  return loaded;
}
