// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LayersInputs } from "./layersBinding";
import { DEFAULT_FORMATTERS } from "./selectionSession";
import type { DataLayers } from "./useDataLayers";

/**
 * What the Layers section is drawn from, as its caller holds it: the layers
 * state and what the mount and the chrome measured. `online` is the device's
 * word, which may be unknown.
 */
export interface LayersPartValues
  extends Pick<
      LayersInputs,
      "intro" | "onShowOnMap" | "map" | "reducedMotion" | "saver"
    >,
    Partial<Pick<LayersInputs, "formatters" | "showTurnOffAll">> {
  /** The layers state, from `createDataLayersReader`. Without it there is no part. */
  readonly layers?: DataLayers;
  /** Whether the device says it is online. Anything but false counts as online. */
  readonly online?: boolean;
  /** Where the chrome covers the map, and the page's reading direction. */
  readonly geometry: Omit<LayersInputs["geometry"], "mapKeyClearance">;
  /** How far up from the bottom edge the map key reaches while it shows. */
  readonly mapKeyClearance: number | null | undefined;
}

/**
 * What the Layers section is drawn from, or nothing without layers. The
 * formatters default to the built-ins, and "Turn off all layers" is offered
 * unless the caller passes false.
 */
export function layersPart({
  layers,
  online,
  formatters = DEFAULT_FORMATTERS,
  showTurnOffAll = true,
  geometry,
  mapKeyClearance,
  ...rest
}: LayersPartValues): LayersInputs | undefined {
  return (
    layers && {
      ...rest,
      layers,
      online: online !== false,
      formatters,
      showTurnOffAll,
      geometry: { ...geometry, mapKeyClearance },
    }
  );
}
