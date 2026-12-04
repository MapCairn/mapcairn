// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  MapCairnMapElement,
  MapCairnMapEventMap,
  MapCairnMapProps,
} from "@mapcairn/sdk";
import type { JSX as SolidJSX } from "@solidjs/web";

/** Solid writes a plain attribute as an attribute, so the element's properties take `prop:`. */
type MapCairnMapSolidProps = {
  [Name in keyof MapCairnMapProps as Name extends keyof MapCairnMapElement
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
