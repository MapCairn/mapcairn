// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type LayerDefinition,
  SAMPLE_ALERT_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  samplePoint,
} from "@mapcairn/core";
import type { DataLayers } from "./dataLayers";
import type { DataLayerState, SelectedFeature } from "./layerTypes";

/** The time the layers of a test read, in milliseconds. */
export const NOW = Date.UTC(2026, 10, 9, 12);

/** A layer that is on, with the features it is given. */
export function layerOf(
  definition: LayerDefinition,
  more: Partial<DataLayerState> = {},
): DataLayerState {
  const features = more.features ?? [];
  return {
    definition,
    enabled: true,
    controls: {},
    status: { kind: "on" },
    features,
    sortId: "",
    sorted: features,
    ...more,
  };
}

/** A selected feature of a feed, which has a card. */
export const alert: SelectedFeature = {
  layer: layerOf(SAMPLE_ALERT_LAYER),
  feature: samplePoint("a", { title: "Alert A", level: "Red" }, [10, 20]),
};

/** A feature found by a tap on a tile layer. */
export const gauge: SelectedFeature = {
  layer: layerOf(SAMPLE_IDENTIFY_LAYER),
  feature: samplePoint("b", { title: "Gauge 5" }),
};

const CALLS = [
  "retryCatalogue",
  "consumeFocus",
  "setEnabled",
  "turnOff",
  "undoTurnOff",
  "moveLayer",
  "setControl",
  "setSort",
  "retry",
  "select",
  "backToChoices",
  "showDetail",
  "hideDetail",
] as const;

/**
 * Makes layers states that have a spy for each action. The test hands over the
 * spy maker, so this file imports no test runner.
 */
export function layersStates<Spy>(spy: () => Spy) {
  /** A layers state. `more` replaces any part of it. */
  return (
    layers: readonly DataLayerState[],
    more: Partial<DataLayers> = {},
  ): DataLayers & Record<(typeof CALLS)[number], Spy> =>
    ({
      layers,
      catalogue: {
        status: "ready",
        skipped: 0,
        refresh: "idle",
        failed: false,
        awaited: false,
      },
      selected: null,
      choices: null,
      detail: null,
      focusPending: false,
      turnedOff: null,
      order: layers.filter(({ enabled }) => enabled).reverse(),
      now: () => NOW,
      ...Object.fromEntries(CALLS.map((name) => [name, spy()])),
      ...more,
    }) as unknown as DataLayers & Record<(typeof CALLS)[number], Spy>;
}
