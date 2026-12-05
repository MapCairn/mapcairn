// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MessageKey } from "@mapcairn/core";
import type { MapCairnMapElement } from "@mapcairn/map";
import { PRODUCT_PATH, SOURCE_REPOSITORY_URL } from "../constants/siteConfig";

/** The id of the map region, which the skip link moves focus to. */
export const MAP_REGION_ID = "map";

/**
 * The whole world, for a first visit with nothing shared or saved. The map
 * starts here only when neither the shared link nor the saved last view has a
 * view.
 */
export const START_VIEW = { latitude: 20, longitude: 10, zoom: 2 } as const;

/** The tools the reference site's map offers, besides zoom, the compass, the credits and the scale. */
export const MAP_TOOLS =
  "search map-options measure directions draw locate settings";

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

/**
 * The first-visit tour. Its words are message keys, so the cards and the step
 * announcements read in the language in use. Raise `version` when the steps
 * change enough that people who answered the old tour should be offered the
 * new one; nothing else offers it again. The answer is saved with it.
 */
export const MAP_TOUR: NonNullable<MapCairnMapElement["tour"]> = {
  version: 1,
  steps: [
    {
      id: "layers",
      heading: "app.tour.layers.heading",
      text: "app.tour.layers.text",
      advance: { kind: "layer-on" },
      target: "map-options",
      side: "end",
      opens: "layers",
    },
    {
      id: "map-shape",
      heading: "app.tour.mapShape.heading",
      text: "app.tour.mapShape.text",
      advance: { kind: "projection-changed" },
      target: "settings",
      side: "end",
    },
    {
      id: "search",
      heading: "app.tour.search.heading",
      text: "app.tour.search.text",
      advance: { kind: "surface", surface: "search" },
      target: "search",
      side: "start",
    },
  ],
  welcome: {
    heading: "app.tour.welcome.heading",
    text: "app.tour.welcome.text",
    announcement: "app.tour.welcome.announcement",
  },
  ending: {
    heading: "app.tour.ending.heading",
    text: "app.tour.ending.text",
  },
};
