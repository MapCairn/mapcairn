// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { SHEET_SCENARIOS as scenarios } from "./scenarios/panels";

const meta = {
  title: "Panels/Basemaps, export and shapes",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const Basemaps = scenarioStory(scenarios.Basemaps);
export const Export = scenarioStory(scenarios.Export);
export const ExportSaving = scenarioStory(scenarios.ExportSaving);
export const ExportFailed = scenarioStory(scenarios.ExportFailed);
export const ShapesListed = scenarioStory(scenarios.ShapesListed);
export const ShapesEmpty = scenarioStory(scenarios.ShapesEmpty);
