// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapDefinition,
  buildAttribution,
  type LayerAttribution,
  type MessageCatalogue,
} from "@mapcairn/core";

/** A link to a page of the host's own, such as its About page. */
export interface AttributionAboutLink {
  /** A path on the host's site (`/about`) or an http or https address. Any other address is left out. */
  readonly href: string;
  /** A name that says where the link goes. */
  readonly label: string;
}

/** One credit as it is drawn. */
export interface CreditEntry {
  /** The credit's wording, which also tells one credit from another. */
  readonly text: string;
  /** The address given for it, if any. It is linked only if it is a web address. */
  readonly href: string | undefined;
}

/** Everything the credits say. */
export interface CreditsContent {
  /** The button's name. */
  readonly buttonLabel: string;
  /** The name of the popover's region. */
  readonly regionName: string;
  /** The map's credits, then the data layers'. */
  readonly entries: readonly CreditEntry[];
  /** The host's About link as given, listed after the credits, or null for none. */
  readonly about: AttributionAboutLink | null;
}

/** What {@link creditsContent} reads. */
export interface CreditsContentInputs {
  readonly basemap: BasemapDefinition;
  readonly layerCredits: readonly LayerAttribution[];
  /**
   * A link to the host's About page, listed after the credits, so a visitor
   * who arrives on the map from a shared link can find the product behind it.
   * Wherever the credits button is drawn, the link is one press away. It
   * opens in the same tab.
   */
  readonly aboutLink: AttributionAboutLink | undefined;
  readonly messages: MessageCatalogue;
  readonly regionName: string;
}

/**
 * The words and links of the credits. A credit the basemap already gives, such
 * as OpenStreetMap's, is listed once. Which addresses become links is decided
 * where they are written into the page.
 */
export function creditsContent({
  basemap,
  layerCredits,
  aboutLink,
  messages,
  regionName,
}: CreditsContentInputs): CreditsContent {
  const mapEntries = buildAttribution(basemap);
  const given = new Set(mapEntries.map((entry) => entry.text));
  return {
    buttonLabel: messages.t("chrome.attribution.label", {}),
    regionName,
    entries: [
      ...mapEntries.map(({ text, href }) => ({ text, href })),
      ...layerCredits
        .filter((credit) => !given.has(credit.text))
        .map(({ text, url }) => ({ text, href: url })),
    ],
    about: aboutLink ?? null,
  };
}
