// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { KEY_SCENARIOS as scenarios } from "./scenarios/key";

const meta = {
  title: "Panels/Map key",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const OneLayer = scenarioStory(scenarios.OneLayer);
export const SeveralLayers = scenarioStory(scenarios.SeveralLayers);
export const WordsOnly = scenarioStory(scenarios.WordsOnly);
export const Minimised = scenarioStory(scenarios.Minimised);
