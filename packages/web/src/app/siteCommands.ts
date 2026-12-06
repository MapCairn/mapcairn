// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { PaletteGroup, PaletteSource } from "@mapcairn/core";
import { PRODUCT_PATH, SOURCE_REPOSITORY_URL } from "../constants/siteConfig";
import { PRIVACY_HREF } from "./mapElementContent";

/** Where the site's commands take a person: the browser's own ways of following a link. */
export interface SiteLinks {
  /** Leaves the page for an address of this site, in this tab. */
  readonly goTo: (href: string) => void;
  /** Opens an address of another site in a new tab. */
  readonly openTab: (href: string) => void;
}

/**
 * The group of the commands the SDK does not own, titled as the About block of
 * Help is, so no new word is needed.
 */
const SITE_GROUP: PaletteGroup = {
  id: "site",
  title: "host.about.heading",
  order: 0,
};

/**
 * The commands the reference site adds to the palette: its privacy policy, the
 * page about the SDK behind it and its source code. Each title is a message
 * key the interface already uses for the same link, so the palette says what
 * the link does and nothing is worded twice.
 */
export function siteCommands({ goTo, openTab }: SiteLinks): PaletteSource {
  return () => [
    {
      id: "site.privacy",
      title: "settings.privacy.link",
      group: SITE_GROUP,
      run: () => goTo(PRIVACY_HREF),
    },
    {
      id: "site.about",
      title: "host.about.product",
      group: SITE_GROUP,
      run: () => goTo(PRODUCT_PATH),
    },
    {
      id: "site.source",
      title: "host.about.link",
      group: SITE_GROUP,
      run: () => openTab(SOURCE_REPOSITORY_URL),
    },
  ];
}
