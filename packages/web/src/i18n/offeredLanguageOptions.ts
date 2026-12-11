// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LanguageOption } from "@mapcairn/core";

/** The language the server renders and the one used when nothing else matches. */
export const DEFAULT_LANGUAGE = "en-GB";

/** The reference host's languages: English only. A host that offers more lists them here, in switcher order. */
export const OFFERED_LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { tag: DEFAULT_LANGUAGE, label: "English" },
];

/** The tags in {@link OFFERED_LANGUAGE_OPTIONS}. */
export const OFFERED_LANGUAGE_TAGS: readonly string[] =
  OFFERED_LANGUAGE_OPTIONS.map(({ tag }) => tag);
