// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { LAYERS_SCENARIOS as scenarios } from "./scenarios/layers";

const meta = {
  title: "Panels/Layers",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const Loading = scenarioStory(scenarios.Loading);
export const NoLayers = scenarioStory(scenarios.NoLayers);
export const Offered = scenarioStory(scenarios.Offered);
export const CatalogueNetworkError = scenarioStory(
  scenarios.CatalogueNetworkError,
);
export const CatalogueInvalid = scenarioStory(scenarios.CatalogueInvalid);
export const Refreshing = scenarioStory(scenarios.Refreshing);
export const RefreshFailed = scenarioStory(scenarios.RefreshFailed);
export const SomeSkipped = scenarioStory(scenarios.SomeSkipped);
export const PointsOn = scenarioStory(scenarios.PointsOn);
export const GroupsOn = scenarioStory(scenarios.GroupsOn);
export const FeatureCardSelect = scenarioStory(scenarios.FeatureCardSelect);
export const FeatureCardSelected = scenarioStory(scenarios.FeatureCardSelected);
export const PointsLoading = scenarioStory(scenarios.PointsLoading);
export const PointsFailed = scenarioStory(scenarios.PointsFailed);
export const PointsInvalid = scenarioStory(scenarios.PointsInvalid);
export const PointsOffline = scenarioStory(scenarios.PointsOffline);
export const OrderOnTheMap = scenarioStory(scenarios.OrderOnTheMap);
export const OrderMoved = scenarioStory(scenarios.OrderMoved);
export const ImagerySlow = scenarioStory(scenarios.ImagerySlow);
export const ImageryUnavailable = scenarioStory(scenarios.ImageryUnavailable);
