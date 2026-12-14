// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { QwikIntrinsicElements } from "@builder.io/qwik";
import type {
  MapCairnMapElement,
  MapCairnMapEventMap,
  MapCairnMapPropertyName,
  MapCairnMapProps,
} from "@mapcairn/sdk";

/**
 * Qwik serialises what a component renders, so only attributes reach the
 * element: set the properties (`services`, `layers`, `about` and the rest) from
 * a `ref` once the element is defined.
 */
type MapCairnMapAttributes = Omit<MapCairnMapProps, MapCairnMapPropertyName>;

type MapCairnMapHandlers = {
  [Name in keyof MapCairnMapEventMap as `on-${Name}$`]?: (
    event: MapCairnMapEventMap[Name],
    element: MapCairnMapElement,
  ) => void;
};

declare module "@builder.io/qwik" {
  namespace QwikJSX {
    interface IntrinsicElements {
      "mapcairn-map": Omit<
        QwikIntrinsicElements["div"],
        keyof MapCairnMapAttributes
      > &
        MapCairnMapAttributes &
        MapCairnMapHandlers;
    }
  }
}
