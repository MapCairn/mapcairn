// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { SETTINGS_SCENARIOS as scenarios } from "./scenarios/panels";

const meta = {
  title: "Panels/Settings",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const Settings = scenarioStory(scenarios.Settings);
export const DarkTheme = scenarioStory(scenarios.DarkTheme);
export const ImperialUnits = scenarioStory(scenarios.ImperialUnits);
export const Help = scenarioStory(scenarios.Help);
