// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapCairnMapElement } from "@mapcairn/map";

/**
 * Lets TypeScript accept the `mapcairn-map` tag in this app's JSX: the
 * attributes as JSX takes them, and the properties React 19 sets on the element
 * once it is defined.
 */
declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "mapcairn-map": import("react").DetailedHTMLProps<
        // `about` is an HTML attribute that takes text, and the element's own
        // property of that name takes an object.
        Omit<import("react").HTMLAttributes<MapCairnMapElement>, "about">,
        MapCairnMapElement
      > & {
        latitude?: number | string;
        longitude?: number | string;
        zoom?: number | string;
        /** Names the map, so its landmarks are told apart from another map's. */
        label?: string;
        /** The tool names, separated by spaces. */
        tools?: string;
        /** The id of the map region. */
        "region-id"?: string;
        /** Present for the map to be wrapped in the page's `main` landmark. */
        "main-landmark"?: boolean;
        services?: MapCairnMapElement["services"];
        messageStore?: MapCairnMapElement["messageStore"];
        notes?: MapCairnMapElement["notes"];
        privacyHref?: MapCairnMapElement["privacyHref"];
        about?: MapCairnMapElement["about"];
        creditsLink?: MapCairnMapElement["creditsLink"];
        engineNotice?: MapCairnMapElement["engineNotice"];
        tour?: MapCairnMapElement["tour"];
      };
    }
  }
}
