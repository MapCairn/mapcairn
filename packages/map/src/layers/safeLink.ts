// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** A provider's link, only when it is plain `https`; null for anything else. */
export function safeLink(value: unknown): string | null {
  if (typeof value !== "string" || !URL.canParse(value)) {
    return null;
  }
  const url = new URL(value);
  return url.protocol === "https:" ? url.href : null;
}
