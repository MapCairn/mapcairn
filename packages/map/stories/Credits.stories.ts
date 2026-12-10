// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { CREDITS_SCENARIOS as scenarios } from "./scenarios/panels";

const meta = {
  title: "Panels/Credits",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const Credits = scenarioStory(scenarios.Credits);
