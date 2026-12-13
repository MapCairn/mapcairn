// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type CatalogueFailure,
  type CatalogueRefresh,
  type FakeMapAdapter,
  type LayerDefinition,
  SAMPLE_ALERT_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_TIME_LAYER,
  samplePoint,
  type TileLayerDefinition,
} from "@mapcairn/core";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { byTestId, DRAW_WAIT_MS, pressButton, untilShown } from "../drive";
import type { Scenario, Steps } from "../scenario";

/**
 * A rainfall layer whose key has words and no swatches, because the provider
 * draws the colours.
 */
export const RAINFALL_LAYER: TileLayerDefinition = {
  ...SAMPLE_TIME_LAYER,
  id: "sample-rainfall",
  name: "Sample rainfall",
  description: "Rainfall in the last half hour.",
  legend: [
    { label: "Light rain" },
    { label: "Moderate rain" },
    { label: "Heavy rain" },
  ],
};

/** The layers every state offers: points, alerts, dated imagery and rainfall. */
export const LAYERS = [
  SAMPLE_FEED_LAYER,
  SAMPLE_ALERT_LAYER,
  SAMPLE_TILE_LAYER,
  RAINFALL_LAYER,
] as const;

/** A second alert layer with the same disclaimer as the first, so a group says it once. */
const SECOND_ALERT_LAYER: LayerDefinition = {
  ...SAMPLE_ALERT_LAYER,
  id: "sample-alerts-two",
  name: "Sample alerts, second feed",
};

/** The layers in two groups, with the two alert layers sharing a disclaimer in the first. */
const GROUPED_LAYERS = [
  SAMPLE_FEED_LAYER,
  SAMPLE_ALERT_LAYER,
  SECOND_ALERT_LAYER,
  { ...RAINFALL_LAYER, group: "Weather" },
] as const;

/** Where the sample points sit, near Cape Town. */
export const POINTS = [
  samplePoint("a", { value: 4 }, [18.42, -33.92]),
  samplePoint("b", { value: 9 }, [18.46, -33.95]),
  samplePoint("c", { value: 2 }, [18.5, -33.9]),
];

/** Opens the layers sheet and waits for its basemaps, which it holds whatever the catalogue holds. */
async function openSheet({ element }: Steps): Promise<void> {
  await pressButton(element, "chrome.bar.layers");
  await untilShown(element, "sheet-section-basemap");
}

/** Opens the layers sheet and waits for its list of layers. */
export async function openLayers(steps: Steps): Promise<void> {
  await openSheet(steps);
  await untilShown(steps.element, "sheet-section-layers");
}

/** Turns a layer on, from its row in the list. */
export async function turnOn(
  { element }: Steps,
  layerId: string,
): Promise<void> {
  const row = await byTestId(element, `layer-${layerId}`);
  const control = await within(row).findByRole(
    "switch",
    {},
    { timeout: DRAW_WAIT_MS },
  );
  await userEvent.click(control);
}

/** Opens the sheet and turns the points layer on. */
async function pointsOn(steps: Steps): Promise<void> {
  await openLayers(steps);
  await turnOn(steps, SAMPLE_FEED_LAYER.id);
}

/** Turns on points, rainfall and imagery, so the Order on the map list has three rows, and returns the list. */
async function orderedThree(steps: Steps): Promise<HTMLElement> {
  await openLayers(steps);
  await turnOn(steps, SAMPLE_TILE_LAYER.id);
  await turnOn(steps, RAINFALL_LAYER.id);
  await turnOn(steps, SAMPLE_FEED_LAYER.id);
  return byTestId(steps.element, "layer-order");
}

/** Taps the first sample point once it is drawn, and waits for its card's Select toggle. */
async function openPointCard(steps: Steps): Promise<void> {
  await pointsOn(steps);
  await byTestId(steps.element, "layer-list-sample-points");
  await waitFor(() =>
    expect(engine(steps).featuresOf(SAMPLE_FEED_LAYER.id)).toHaveLength(
      POINTS.length,
    ),
  );
  engine(steps).simulateFeatureTap(SAMPLE_FEED_LAYER.id, "a");
  await byTestId(steps.element, "feature-card-select");
}

/** The map the services drew. */
function engine({ services }: Steps): FakeMapAdapter {
  return services.fakes.maps[0] as FakeMapAdapter;
}

/** A catalogue that could not load, for the reason given. */
function catalogueFailing(reason: CatalogueFailure): Scenario {
  return {
    tools: "layers",
    script: ({ fakes }) => fakes.layers.setState({ status: "failed", reason }),
    play: openLayers,
  };
}

/** A catalogue that has its list and is being refreshed, or failed to be. */
function refreshing(refresh: CatalogueRefresh): Scenario {
  return {
    tools: "layers",
    script: ({ fakes }) =>
      fakes.layers.setState({
        status: "ready",
        layers: LAYERS,
        skipped: [],
        refresh,
      }),
    play: openLayers,
  };
}

/** The states of the layer catalogue, one for each way it can fail and each stage of a refresh. */
export const CATALOGUE_STATES = {
  failures: {
    network: catalogueFailing("network"),
    unauthorised: catalogueFailing("unauthorised"),
    "rate-limited": catalogueFailing("rate-limited"),
    server: catalogueFailing("server"),
    invalid: catalogueFailing("invalid"),
  } satisfies Record<CatalogueFailure, Scenario>,
  refreshes: {
    idle: refreshing("idle"),
    loading: refreshing("loading"),
    failed: refreshing("failed"),
  } satisfies Record<CatalogueRefresh, Scenario>,
} as const;

/** The states of the layers sheet. */
export const LAYERS_SCENARIOS = {
  Loading: {
    tools: "layers",
    script: ({ fakes }) => fakes.layers.setState({ status: "loading" }),
    play: openLayers,
  },
  NoLayers: {
    tools: "layers",
    script: ({ fakes }) => fakes.layers.setLayers([]),
    play: openSheet,
  },
  Offered: {
    tools: "layers",
    script: ({ fakes }) => fakes.layers.setLayers(LAYERS),
    play: openLayers,
  },
  CatalogueNetworkError: CATALOGUE_STATES.failures.network,
  CatalogueInvalid: CATALOGUE_STATES.failures.invalid,
  Refreshing: CATALOGUE_STATES.refreshes.loading,
  RefreshFailed: CATALOGUE_STATES.refreshes.failed,
  SomeSkipped: {
    tools: "layers",
    script: ({ fakes }) =>
      fakes.layers.setState({
        status: "ready",
        layers: LAYERS,
        skipped: [{ id: "broken", problems: ["source.url: is not a URL"] }],
        refresh: "idle",
      }),
    play: openLayers,
  },
  PointsOn: {
    tools: "layers",
    script: ({ fakes }) => {
      fakes.layers.setLayers(LAYERS);
      fakes.layerSource.setFeatures(SAMPLE_FEED_LAYER.id, POINTS);
    },
    play: async (steps) => {
      await pointsOn(steps);
      await byTestId(steps.element, "layer-list-sample-points");
    },
  },
  GroupsOn: {
    tools: "layers",
    script: ({ fakes }) => fakes.layers.setLayers(GROUPED_LAYERS),
    play: async (steps) => {
      await openLayers(steps);
      for (const { id } of GROUPED_LAYERS) {
        await turnOn(steps, id);
      }
      await byTestId(steps.element, `layer-details-${GROUPED_LAYERS[3].id}`);
    },
  },
  FeatureCardSelect: {
    tools: "layers",
    script: ({ fakes }) => {
      fakes.layers.setLayers(LAYERS);
      fakes.layerSource.setFeatures(SAMPLE_FEED_LAYER.id, POINTS);
    },
    play: openPointCard,
  },
  FeatureCardSelected: {
    tools: "layers",
    script: ({ fakes }) => {
      fakes.layers.setLayers(LAYERS);
      fakes.layerSource.setFeatures(SAMPLE_FEED_LAYER.id, POINTS);
      fakes.selection.replace([
        { layerId: SAMPLE_FEED_LAYER.id, featureId: "a" },
      ]);
    },
    play: openPointCard,
  },
  PointsLoading: {
    tools: "layers",
    script: ({ fakes }) => {
      fakes.layers.setLayers(LAYERS);
      fakes.layerSource.hold();
    },
    play: async (steps) => {
      await pointsOn(steps);
      await byTestId(steps.element, "layer-status-sample-points");
    },
  },
  PointsFailed: {
    tools: "layers",
    script: ({ fakes }) => {
      fakes.layers.setLayers(LAYERS);
      fakes.layerSource.fail(SAMPLE_FEED_LAYER.id, "network");
    },
    play: async (steps) => {
      await pointsOn(steps);
      await byTestId(steps.element, "layer-retry-sample-points");
    },
  },
  PointsInvalid: {
    tools: "layers",
    script: ({ fakes }) => {
      fakes.layers.setLayers(LAYERS);
      fakes.layerSource.fail(SAMPLE_FEED_LAYER.id, "invalid");
    },
    play: async (steps) => {
      await pointsOn(steps);
      await byTestId(steps.element, "layer-status-sample-points");
    },
  },
  PointsOffline: {
    tools: "layers",
    script: ({ fakes }) => {
      fakes.layers.setLayers(LAYERS);
      fakes.preferences.set({ online: false });
    },
    play: async (steps) => {
      await pointsOn(steps);
      await byTestId(steps.element, "layer-status-sample-points");
    },
  },
  OrderOnTheMap: {
    tools: "layers",
    script: ({ fakes }) => {
      fakes.layers.setLayers(LAYERS);
      fakes.layerSource.setFeatures(SAMPLE_FEED_LAYER.id, POINTS);
    },
    play: async (steps) => {
      await orderedThree(steps);
    },
  },
  OrderMoved: {
    tools: "layers",
    script: ({ fakes }) => {
      fakes.layers.setLayers(LAYERS);
      fakes.layerSource.setFeatures(SAMPLE_FEED_LAYER.id, POINTS);
    },
    play: async (steps) => {
      const list = await orderedThree(steps);
      await userEvent.click(
        await within(list).findByRole("button", {
          name: `Move ${SAMPLE_TILE_LAYER.name} up`,
        }),
      );
    },
  },
  ImagerySlow: {
    tools: "layers",
    script: ({ fakes }) => fakes.layers.setLayers(LAYERS),
    play: async (steps) => {
      await openLayers(steps);
      await turnOn(steps, SAMPLE_TILE_LAYER.id);
      engine(steps).simulateTileLayerSlow(SAMPLE_TILE_LAYER.id);
      await byTestId(steps.element, "layer-status-sample-imagery");
    },
  },
  ImageryUnavailable: {
    tools: "layers",
    script: ({ fakes }) => fakes.layers.setLayers(LAYERS),
    play: async (steps) => {
      await openLayers(steps);
      await turnOn(steps, SAMPLE_TILE_LAYER.id);
      engine(steps).simulateTileLayerFailure(SAMPLE_TILE_LAYER.id);
      await byTestId(steps.element, "layer-status-sample-imagery");
    },
  },
} as const satisfies Record<string, Scenario>;
