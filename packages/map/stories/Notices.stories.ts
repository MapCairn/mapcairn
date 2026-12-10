// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { NOTICE_SCENARIOS as scenarios } from "./scenarios/notices";

const meta = {
  title: "Notices/Banners and failures",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const WebGlMissing = scenarioStory(scenarios.WebGlMissing);
export const EngineLoadFailed = scenarioStory(scenarios.EngineLoadFailed);
export const EngineStopped = scenarioStory(scenarios.EngineStopped);
export const TileError = scenarioStory(scenarios.TileError);
export const BasemapFailed = scenarioStory(scenarios.BasemapFailed);
export const BasemapUnavailable = scenarioStory(scenarios.BasemapUnavailable);
export const Offline = scenarioStory(scenarios.Offline);
export const BackOnline = scenarioStory(scenarios.BackOnline);
