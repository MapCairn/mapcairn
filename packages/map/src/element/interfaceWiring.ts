// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LayersUrlState } from "@mapcairn/core";
import type { MapController } from "../controller/types";
import { createDataLayersReader } from "../layers/dataLayersReader";
import type { DataLayerState } from "../layers/layerTypes";
import type { InterfaceBridge } from "./interfaceBridge";
import type { MountSessions } from "./mountSessions";
import type { MapLayersState } from "./stores";

/**
 * The language the layers are read in by a reader whose output no person
 * reads in that language: it only orders a layer's features.
 */
export const READ_LANGUAGE = "en";

/** What {@link wireInterface} joins. */
export interface InterfaceWiringInputs {
  /** The map's controller, told what the layers put in the link, and asked to open Draw. */
  readonly controller: Pick<
    MapController,
    "layersChanged" | "openDraw" | "closeDraw" | "closeDrawQuietly"
  >;
  /** Where the layers are published and the handle's actions are lent. */
  readonly bridge: Pick<InterfaceBridge, "connect" | "publishLayers">;
  /** The layers and the shapes the mount holds. */
  readonly sessions: Pick<MountSessions, "layers" | "draw">;
  /** Whether the page asked for Draw. A handle's measurement is dropped without it. */
  readonly canDraw: boolean;
  /** Whether DOM focus is inside the map, so closing Draw may return focus to its button. */
  readonly focusInside: () => boolean;
}

/** The layers' state as the handle's store holds it. */
function layersStateOf(
  status: MapLayersState["catalog"],
  layers: readonly DataLayerState[],
): MapLayersState {
  return {
    catalog: status,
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
 * the handle is lent the layers' switch and the measurement, which it shows in Draw; and the layers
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
  canDraw,
  focusInside,
}: InterfaceWiringInputs): () => void {
  const { layers, draw } = sessions;
  const reader = createDataLayersReader(layers);
  let linked: LayersUrlState | undefined;
  const follow = () => {
    // The language only orders a layer's features, which are not published.
    const read = reader.read(READ_LANGUAGE);
    if (read.urlValue !== linked) {
      linked = read.urlValue;
      controller.layersChanged(read.urlValue);
    }
    bridge.publishLayers(layersStateOf(read.catalog.status, read.layers));
  };
  const disconnect = bridge.connect({
    setLayerEnabled: layers.setEnabled,
    refreshLayer: layers.refresh,
    showMeasurement: (mode, points) => {
      if (!canDraw) {
        return;
      }
      controller.openDraw();
      draw.showPoints(
        mode === "distance" ? "line" : "polygon",
        points.map(({ lat, lng }) => ({ lat, lng })),
      );
    },
    closeMeasurement: () => {
      if (!canDraw) {
        return;
      }
      if (focusInside()) {
        controller.closeDraw();
      } else {
        controller.closeDrawQuietly();
      }
    },
  });
  // First, so a layer a page turns on as the first ones are published is heard.
  const stopLayers = layers.subscribe(follow);
  follow();
  return () => {
    stopLayers();
    disconnect();
  };
}
