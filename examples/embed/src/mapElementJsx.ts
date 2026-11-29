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
        import("react").HTMLAttributes<MapCairnMapElement>,
        MapCairnMapElement
      > & {
        latitude?: number | string;
        longitude?: number | string;
        zoom?: number | string;
        label?: string;
        /** The tool names, separated by spaces. */
        tools?: string;
        /** The id of the map region. */
        "region-id"?: string;
        services?: MapCairnMapElement["services"];
        notes?: MapCairnMapElement["notes"];
      };
    }
  }
}
