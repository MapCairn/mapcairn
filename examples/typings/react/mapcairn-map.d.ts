// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  MapCairnMapElement,
  MapCairnMapEventMap,
  MapCairnMapProps,
} from "@mapcairn/sdk";
import type { DetailedHTMLProps, HTMLAttributes } from "react";

type MapCairnMapHandlers = {
  [Name in keyof MapCairnMapEventMap as `on${Name}`]?: (
    event: MapCairnMapEventMap[Name],
  ) => void;
};

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "mapcairn-map": DetailedHTMLProps<
        Omit<HTMLAttributes<MapCairnMapElement>, keyof MapCairnMapProps>,
        MapCairnMapElement
      > &
        MapCairnMapProps &
        MapCairnMapHandlers;
    }
  }
}
