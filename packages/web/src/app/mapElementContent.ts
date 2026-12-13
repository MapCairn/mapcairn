// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapCairnMapElement, MapTool } from "@mapcairn/map";
import { PRODUCT_PATH, SOURCE_REPOSITORY_URL } from "../constants/siteConfig";
import { hostMessage } from "../i18n/hostMessages";
import { headerLink } from "../product/siteChrome";

/** The id of the map region, which the skip link moves focus to. */
export const MAP_REGION_ID = "map";

/**
 * The whole world, for a first visit with nothing shared or saved. The map
 * starts here only when neither the shared link nor the saved last view has a
 * view.
 */
export const START_VIEW = { latitude: 20, longitude: 10, zoom: 2 } as const;

/**
 * The tools the reference site's map offers, besides zoom, the compass, the
 * credits and the scale. The map element and the server skeleton both take
 * this list, so the controls do not move when the map mounts.
 */
export const MAP_TOOLS: readonly MapTool[] = [
  "search",
  "layers",
  "directions",
  "draw",
  "locate",
  "settings",
  "commands",
];

/** The path of the privacy page, which Settings links to. */
export const PRIVACY_HREF = "/privacy";

/**
 * The notes the reference site words for what the map does not know. Each is the
 * site's own English text, shown as written.
 */
export const MAP_NOTES: NonNullable<MapCairnMapElement["notes"]> = {
  privacy: hostMessage("host.notes.privacy"),
  routing: hostMessage("host.notes.routing"),
  pinLookup: hostMessage("host.notes.pinLookup"),
};

/**
 * The About block in Help: that the site is open source under the Apache-2.0
 * licence, the way back to the product page at `/`, the documentation and the
 * blog (their addresses from `scripts/siteChrome.json`) and a link to its source code.
 */
export const MAP_ABOUT: NonNullable<MapCairnMapElement["about"]> = {
  heading: hostMessage("host.about.heading"),
  text: hostMessage("host.about.text"),
  link: { href: SOURCE_REPOSITORY_URL, label: hostMessage("host.about.link") },
  homeLink: { href: PRODUCT_PATH, label: hostMessage("host.about.product") },
  links: [
    { href: headerLink("Docs").href, label: hostMessage("host.about.docs") },
    { href: headerLink("Blog").href, label: hostMessage("host.about.blog") },
  ],
};

/** The link to the product page, listed after the map credits. */
export const MAP_CREDITS_LINK: NonNullable<MapCairnMapElement["creditsLink"]> =
  { href: PRODUCT_PATH, label: hostMessage("host.credits.about") };

/**
 * What the map says when it cannot start or stops working. Its button sends
 * `mapcairn-notice-action`, and the page reloads.
 */
export const MAP_ENGINE_NOTICE = {
  failed: "app.banner.engineFailed",
  stopped: hostMessage("app.banner.engineStopped"),
  action: hostMessage("app.reload"),
} satisfies NonNullable<MapCairnMapElement["engineNotice"]>;
