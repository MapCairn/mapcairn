// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { SEARCH_SCENARIOS } from "./scenarios/search";

const meta = {
  title: "Tools/Search",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const Idle = scenarioStory(SEARCH_SCENARIOS.Idle);
export const Suggestions = scenarioStory(SEARCH_SCENARIOS.Suggestions);
export const Searching = scenarioStory(SEARCH_SCENARIOS.Searching);
export const Results = scenarioStory(SEARCH_SCENARIOS.Results);
export const NoResults = scenarioStory(SEARCH_SCENARIOS.NoResults);
export const Offline = scenarioStory(SEARCH_SCENARIOS.Offline);
export const NetworkError = scenarioStory(SEARCH_SCENARIOS.NetworkError);
export const AccessRefused = scenarioStory(SEARCH_SCENARIOS.AccessRefused);
export const RateLimited = scenarioStory(SEARCH_SCENARIOS.RateLimited);
export const ServerError = scenarioStory(SEARCH_SCENARIOS.ServerError);
export const Failed = scenarioStory(SEARCH_SCENARIOS.Failed);
