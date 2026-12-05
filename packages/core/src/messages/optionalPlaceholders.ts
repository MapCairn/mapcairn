// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageKey } from "../ports/messages";

/**
 * The placeholders a message is still given that its English text does not
 * use, by key. A translation may use one or leave it out.
 */
export const OPTIONAL_PLACEHOLDERS: Readonly<
  Partial<Record<MessageKey, readonly string[]>>
> = {
  // The travel mode as a participle, for a language that words a route with it.
  "tools.directions.routeSummary": ["how"],
};

/** The optional placeholders of `key`, which may be any catalogue's key. */
export function optionalPlaceholdersOf(key: string): readonly string[] {
  const table: Readonly<Partial<Record<string, readonly string[]>>> =
    OPTIONAL_PLACEHOLDERS;
  return Object.hasOwn(table, key) ? (table[key] ?? []) : [];
}
