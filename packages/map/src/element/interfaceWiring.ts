// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LayersUrlState } from "@mapcairn/core";
import type { MapController } from "../controller/types";
import { createDataLayersReader } from "../layers/dataLayersReader";
import type { DataLayerState } from "../layers/layerTypes";
import type { InterfaceBridge } from "./interfaceBridge";
import type { MountSessions } from "./mountSessions";
import type { MapLayersState } from "./stores";

/** The language the layers are read in, which no published value depends on. */
const READ_LANGUAGE = "en";

/** What {@link wireInterface} joins. */
export interface InterfaceWiringInputs {
  /** The map's controller, told what the layers put in the link, and asked to open the measuring tool. */
  readonly controller: Pick<MapController, "layersChanged" | "openMeasure">;
  /** Where the layers are published and the handle's actions are lent. */
  readonly bridge: Pick<InterfaceBridge, "connect" | "publishLayers">;
  /** The layers and the measurement the mount holds. */
  readonly sessions: Pick<MountSessions, "layers" | "measure">;
  /** Whether the page asked for the measuring tool. A handle's measurement is dropped without it. */
  readonly canMeasure: boolean;
}

/** The layers' state as the handle's store holds it. */
function layersStateOf(
  status: MapLayersState["catalogue"],
  layers: readonly DataLayerState[],
): MapLayersState {
  return {
    catalogue: status,
    layers: layers.map(({ definition, enabled, status: layer }) => ({
      id: definition.id,
      enabled,
      status: layer.kind,
    })),
  };
}

/**
 * Joins the map's interface to what is outside it, with no framework: the
 * controller is told what the layers put in the link, each time it changes;
 * the handle is lent the layers' switch and the measurement; and the layers
 * are published to the handle's store. Call it once, after the interface is
 * drawn, and call what it returns when the map is removed.
 *
 * @returns How to stop. The handle's actions are taken back and the layers
 *   stop being published.
 */
export function wireInterface({
  controller,
  bridge,
  sessions,
  canMeasure,
}: InterfaceWiringInputs): () => void {
  const { layers, measure } = sessions;
  const reader = createDataLayersReader(layers);
  let linked: LayersUrlState | undefined;
  const follow = () => {
    // The language only orders a layer's features, which are not published.
    const read = reader.read(READ_LANGUAGE);
    if (read.urlValue !== linked) {
      linked = read.urlValue;
      controller.layersChanged(read.urlValue);
    }
    bridge.publishLayers(layersStateOf(read.catalogue.status, read.layers));
  };
  const disconnect = bridge.connect({
    setLayerEnabled: layers.setEnabled,
    showMeasurement: (mode, points) => {
      if (!canMeasure) {
        return;
      }
      controller.openMeasure();
      measure.setMode(mode);
      measure.clear();
      for (const point of points) {
        measure.addPoint({ lat: point.lat, lng: point.lng });
      }
    },
  });
  follow();
  const stopLayers = layers.subscribe(follow);
  return () => {
    stopLayers();
    disconnect();
  };
}
