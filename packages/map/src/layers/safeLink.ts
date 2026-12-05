// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/** A provider's link, only when it is plain `https`; null for anything else. */
export function safeLink(value: unknown): string | null {
  if (typeof value !== "string" || !URL.canParse(value)) {
    return null;
  }
  const url = new URL(value);
  return url.protocol === "https:" ? url.href : null;
}
