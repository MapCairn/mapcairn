// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageKey } from "@mapcairn/core";
import type { MapCairnMapElement, MapTool } from "@mapcairn/map";
import { PRODUCT_PATH, SOURCE_REPOSITORY_URL } from "../constants/siteConfig";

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
 * The notes the reference site words for what the map does not know. Each is a
 * message key, so the map shows it in the language in use.
 */
export const MAP_NOTES: NonNullable<MapCairnMapElement["notes"]> = {
  privacy: "host.notes.privacy",
  routing: "host.notes.routing",
  pinLookup: "host.notes.pinLookup",
};

/**
 * The About block in Help: that the site is open source under the Apache-2.0 licence, a
 * link to its source code and the way back to the product page at `/`.
 */
export const MAP_ABOUT: NonNullable<MapCairnMapElement["about"]> = {
  heading: "host.about.heading",
  text: "host.about.text",
  link: { href: SOURCE_REPOSITORY_URL, label: "host.about.link" },
  homeLink: { href: PRODUCT_PATH, label: "host.about.product" },
};

/** The link to the product page, listed after the map credits. */
export const MAP_CREDITS_LINK: NonNullable<MapCairnMapElement["creditsLink"]> =
  { href: PRODUCT_PATH, label: "host.credits.about" };

/**
 * What the map says when it cannot start or stops working. Its button sends
 * `mapcairn-notice-action`, and the page reloads.
 */
export const MAP_ENGINE_NOTICE = {
  failed: "app.banner.engineFailed",
  stopped: "app.banner.engineStopped",
  action: "app.reload",
} as const satisfies NonNullable<MapCairnMapElement["engineNotice"]> &
  Record<"failed" | "stopped" | "action", MessageKey>;
