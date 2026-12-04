// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  MapCairnMapElement,
  MapCairnMapEventMap,
  MapCairnMapProps,
} from "@mapcairn/sdk";
import type { HTMLAttributes } from "vue";

declare module "vue" {
  interface GlobalComponents {
    "mapcairn-map": new () => {
      $props: Omit<HTMLAttributes, keyof MapCairnMapProps> & MapCairnMapProps;
      $emit: <Name extends keyof MapCairnMapEventMap>(
        event: Name,
        payload: MapCairnMapEventMap[Name],
      ) => void;
      $el: MapCairnMapElement;
    };
  }
}
