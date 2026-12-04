// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapCairnMapElement, MapCairnMapProps } from "@mapcairn/sdk";

/**
 * An `.astro` template renders to HTML, so only attributes reach the element:
 * the properties (`services`, `layers`, `about` and the rest) are set from a
 * client script, and events are listened for there too.
 */
type MapCairnMapAttributes = Omit<MapCairnMapProps, keyof MapCairnMapElement>;

declare global {
  namespace astroHTML.JSX {
    interface IntrinsicElements {
      "mapcairn-map": astroHTML.JSX.HTMLAttributes & MapCairnMapAttributes;
    }
  }
}
