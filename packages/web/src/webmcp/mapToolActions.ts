// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
  type Services,
  type ThemeChoice,
} from "@mapcairn/core";
import type { MapCairnMapElement } from "@mapcairn/map";
import type { UseMapModelContextToolsOptions } from "./useMapModelContextTools";

/** What the WebMCP tools need besides the search provider: the map's actions and the services' answers. */
export type MapToolActions = Omit<UseMapModelContextToolsOptions, "provider">;

/**
 * The map's actions for the WebMCP tools, over the `<mapcairn-map>` element
 * and the services it was given. The element is read when an action runs,
 * because it is drawn after the tools are registered and may be drawn again.
 * An action does nothing while there is no element or no map. Showing a
 * result is the element's `showResult`, which does what the search box does.
 */
export function createMapToolActions(
  getElement: () => MapCairnMapElement | null,
  services: Services,
): MapToolActions {
  return {
    basemaps: services.basemaps ?? BUILT_IN_BASEMAP_CATALOGUE,
    flyTo: (result) => getElement()?.showResult(result),
    chooseBasemap: (id) => getElement()?.chooseBasemap(id),
    setTheme: (choice: ThemeChoice) => services.settings.set({ theme: choice }),
    showMeasurement: (mode, points) =>
      getElement()?.showMeasurement(mode, points),
    getUnits: () => services.settings.get().units,
  };
}
