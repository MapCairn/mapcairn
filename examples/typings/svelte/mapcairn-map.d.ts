// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  MapCairnMapElement,
  MapCairnMapEventMap,
  MapCairnMapProps,
} from "@mapcairn/sdk";
import type { HTMLAttributes } from "svelte/elements";

type MapCairnMapHandlers = {
  [Name in keyof MapCairnMapEventMap as `on:${Name}` | `on${Name}`]?: (
    event: MapCairnMapEventMap[Name],
  ) => void;
};

declare global {
  namespace svelteHTML {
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
