// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type LayerAttribution,
  type MessageCatalogue,
  type RoutingCredit,
  resolveText,
} from "@mapcairn/core";
import { isWebAddress } from "../ui/linkAddress";

/** One of the provider's credits as the map's credits list it, with a link only to a web address. */
function listed(
  { text, url }: RoutingCredit,
  messages: MessageCatalogue,
): LayerAttribution {
  const words = resolveText(messages, text);
  return url !== undefined && isWebAddress(url)
    ? { text: words, url }
    : { text: words };
}

/**
 * The credits listed after the basemap's while a route or travel-time area is
 * drawn: what the routing provider asks for, in the active language, then the
 * layers'. The same words are listed once, as the credits list each by its
 * words.
 */
export function routeCredits(
  asked: readonly RoutingCredit[] | undefined,
  messages: MessageCatalogue,
  layerCredits: readonly LayerAttribution[],
): readonly LayerAttribution[] {
  const byWords = new Map<string, LayerAttribution>();
  for (const credit of [
    ...(asked ?? []).map((entry) => listed(entry, messages)),
    ...layerCredits,
  ]) {
    if (!byWords.has(credit.text)) {
      byWords.set(credit.text, credit);
    }
  }
  return [...byWords.values()];
}
