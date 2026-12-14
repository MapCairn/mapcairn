// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  MapCairnMapElement,
  MapCairnMapEventMap,
  MapCairnMapPropertyName,
  MapCairnMapProps,
} from "@mapcairn/sdk";
import type { JSX as SolidJSX } from "@solidjs/web";

/** Solid writes a plain attribute as an attribute, so the element's properties take `prop:`. */
type MapCairnMapSolidProps = {
  [Name in keyof MapCairnMapProps as Name extends MapCairnMapPropertyName
    ? `prop:${Name}`
    : Name]: MapCairnMapProps[Name];
};

type MapCairnMapHandlers = {
  [Name in keyof MapCairnMapEventMap as `on:${Name}`]?: (
    event: MapCairnMapEventMap[Name],
  ) => void;
};

declare module "@solidjs/web" {
  namespace JSX {
    interface IntrinsicElements {
      "mapcairn-map": Omit<
        SolidJSX.HTMLAttributes<MapCairnMapElement>,
        keyof MapCairnMapProps
      > &
        MapCairnMapSolidProps &
        MapCairnMapHandlers;
    }
  }
}
