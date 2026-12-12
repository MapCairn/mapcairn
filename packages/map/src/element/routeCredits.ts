// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type AttributionEntry,
  type DefinitionText,
  type MessageCatalogue,
  resolveText,
} from "@mapcairn/core";
import { isWebAddress } from "../ui/linkAddress";

/** Whether `value` has the shape of a definition's text: a string, or a host key with its words. */
function isDefinitionText(value: unknown): value is DefinitionText {
  if (typeof value === "string") {
    return true;
  }
  const host = value as { readonly key?: unknown; readonly text?: unknown };
  return typeof host?.key === "string" && typeof host.text === "string";
}

/**
 * One of the provider's credits as the map's credits list it, with a link only
 * to a web address, or nothing for an entry with no words to show.
 */
function listed(entry: unknown, messages: MessageCatalogue) {
  const { text, url } = (entry ?? {}) as {
    readonly text?: unknown;
    readonly url?: unknown;
  };
  const words = isDefinitionText(text) ? resolveText(messages, text) : "";
  if (words.trim() === "") {
    return [];
  }
  return [
    typeof url === "string" && isWebAddress(url)
      ? { text: words, href: url }
      : { text: words },
  ];
}

/**
 * The credits listed after the basemap's while a route or travel-time area is
 * drawn: what the routing provider asks for, in the active language, then the
 * layers'. The same words are listed once, as the credits list each by its
 * words.
 *
 * @param asked - The provider's `credits`. A page's provider may be plain
 *   JavaScript and these are read while the map draws, so anything but a list,
 *   and an entry with no words, is left out and never throws.
 */
export function routeCredits(
  asked: unknown,
  messages: MessageCatalogue,
  layerCredits: readonly AttributionEntry[],
): readonly AttributionEntry[] {
  const byWords = new Map<string, AttributionEntry>();
  for (const credit of [
    ...(Array.isArray(asked) ? asked : []).flatMap((entry) =>
      listed(entry, messages),
    ),
    ...layerCredits,
  ]) {
    if (!byWords.has(credit.text)) {
      byWords.set(credit.text, credit);
    }
  }
  return [...byWords.values()];
}
