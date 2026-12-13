// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { DIRECTIONS_SCENARIOS as scenarios } from "./scenarios/directions";

const meta = {
  title: "Tools/Directions",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const Empty = scenarioStory(scenarios.Empty);
export const OneStop = scenarioStory(scenarios.OneStop);
export const Loading = scenarioStory(scenarios.Loading);
export const Routed = scenarioStory(scenarios.Routed);
export const ReachableArea = scenarioStory(scenarios.ReachableArea);
export const NetworkError = scenarioStory(scenarios.NetworkError);
export const InvalidRequest = scenarioStory(scenarios.InvalidRequest);
export const NoRoute = scenarioStory(scenarios.NoRoute);
export const RateLimited = scenarioStory(scenarios.RateLimited);
export const AccessRefused = scenarioStory(scenarios.AccessRefused);
export const ServerError = scenarioStory(scenarios.ServerError);
export const UnsupportedMode = scenarioStory(scenarios.UnsupportedMode);
