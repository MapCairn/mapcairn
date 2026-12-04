// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  MapCairnMapElement,
  MapCairnMapEventMap,
  MapCairnMapProps,
} from "@mapcairn/sdk";
import type { HTMLAttributes } from "preact";

type MapCairnMapHandlers = {
  [Name in keyof MapCairnMapEventMap as `on${Name}`]?: (
    event: MapCairnMapEventMap[Name],
  ) => void;
};

declare module "preact" {
  namespace JSX {
    interface IntrinsicElements {
      "mapcairn-map": Omit<
        HTMLAttributes<MapCairnMapElement>,
        keyof MapCairnMapProps
      > &
        MapCairnMapProps &
        MapCairnMapHandlers;
    }
  }
}
