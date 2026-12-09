// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LatLng } from "@mapcairn/core";
import type { MeasureMode } from "./measureMode";
import {
  createValueStore,
  type MapLayersState,
  type MapStore,
  NO_LAYERS,
  sameLayers,
} from "./stores";

/** What a map's interface does when its handle is asked to. */
export interface InterfaceActions {
  /** Turns a layer on or off. An id the map does not offer is ignored. */
  readonly setLayerEnabled: (id: string, enabled: boolean) => void;
  /** Opens Draw with these points as an unfinished line or area, replacing the unfinished shape an earlier call made. */
  readonly showMeasurement: (
    mode: MeasureMode,
    points: readonly LatLng[],
  ) => void;
  /** Closes Draw as Done does, dropping a shape that was not finished. */
  readonly closeMeasurement: () => void;
  /** Loads a layer again, or has its tiles requested again. An id the map does not offer is ignored. */
  readonly refreshLayer: (id: string) => void;
}

/**
 * Joins a map's handle to its interface. The interface holds the layers, so it
 * tells the bridge what they are and lends it the action; the handle reads the
 * one and calls the other. Until the interface connects, and after it lets go,
 * the layers are `NO_LAYERS` and the action does nothing.
 *
 * @internal
 */
export interface InterfaceBridge {
  /** The layers the interface reported. */
  readonly layers: MapStore<MapLayersState>;
  /** Reports the layers' state. */
  readonly publishLayers: (state: MapLayersState) => void;
  /** Lends the interface's actions. Returns the function that takes them back, which also forgets the layers. */
  readonly connect: (actions: InterfaceActions) => () => void;
  readonly setLayerEnabled: InterfaceActions["setLayerEnabled"];
  readonly showMeasurement: InterfaceActions["showMeasurement"];
  readonly closeMeasurement: InterfaceActions["closeMeasurement"];
  readonly refreshLayer: InterfaceActions["refreshLayer"];
  /** Forgets the layers and the actions. Safe to call again. */
  readonly release: () => void;
}

/** Makes the bridge of one map. */
export function createInterfaceBridge(): InterfaceBridge {
  const layers = createValueStore<MapLayersState>(NO_LAYERS, sameLayers);
  let actions: InterfaceActions | undefined;
  const release = () => {
    actions = undefined;
    layers.set(NO_LAYERS);
  };
  return {
    layers: { getState: layers.getState, subscribe: layers.subscribe },
    publishLayers: (state) => {
      if (actions !== undefined) {
        layers.set(state);
      }
    },
    connect: (lent) => {
      actions = lent;
      return () => {
        if (actions === lent) {
          release();
        }
      };
    },
    setLayerEnabled: (id, enabled) => actions?.setLayerEnabled(id, enabled),
    showMeasurement: (mode, points) => actions?.showMeasurement(mode, points),
    closeMeasurement: () => actions?.closeMeasurement(),
    refreshLayer: (id) => actions?.refreshLayer(id),
    release,
  };
}
