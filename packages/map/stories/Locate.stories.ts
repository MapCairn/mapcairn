// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { LOCATE_SCENARIOS as scenarios } from "./scenarios/locate";

const meta = {
  title: "Tools/Locate me",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const Ready = scenarioStory(scenarios.Ready);
export const Locating = scenarioStory(scenarios.Locating);
export const Located = scenarioStory(scenarios.Located);
export const Denied = scenarioStory(scenarios.Denied);
export const Unavailable = scenarioStory(scenarios.Unavailable);
export const TimedOut = scenarioStory(scenarios.TimedOut);
