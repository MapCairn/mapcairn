// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * The prefixes of the keys only the reference host shows, as data for the
 * lint tests and `catalogue:check`. `HostMessageKey` (in `languagePack.ts`)
 * says the same in the type system, and `hostKeys.test.ts` keeps the two equal.
 * Not shipped, so it is not part of the public API.
 */
export const HOST_MESSAGE_KEY_PREFIXES = ["layer.", "privacy."] as const;

/** Whether a message key is one only the host shows. */
export function isHostMessageKey(key: string): boolean {
  return HOST_MESSAGE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}
