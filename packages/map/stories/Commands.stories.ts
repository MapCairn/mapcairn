// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { COMMANDS_SCENARIOS as scenarios } from "./scenarios/locate";

const meta = {
  title: "Tools/Commands",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const Palette = scenarioStory(scenarios.Palette);
export const NoMatches = scenarioStory(scenarios.NoMatches);
