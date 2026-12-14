// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapCairnMapPropertyName, MapCairnMapProps } from "@mapcairn/sdk";

/**
 * An `.astro` template renders to HTML, so only attributes reach the element:
 * the properties (`services`, `layers`, `about` and the rest) are set from a
 * client script, and events are listened for there too.
 */
type MapCairnMapAttributes = Omit<MapCairnMapProps, MapCairnMapPropertyName>;

declare global {
  namespace astroHTML.JSX {
    interface IntrinsicElements {
      "mapcairn-map": astroHTML.JSX.HTMLAttributes & MapCairnMapAttributes;
    }
  }
}
