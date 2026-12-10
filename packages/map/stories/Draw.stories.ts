// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { DRAW_SCENARIOS as scenarios } from "./scenarios/draw";

const meta = {
  title: "Tools/Draw",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const Ready = scenarioStory(scenarios.Ready);
export const Point = scenarioStory(scenarios.Point);
export const Line = scenarioStory(scenarios.Line);
export const Area = scenarioStory(scenarios.Area);
export const Circle = scenarioStory(scenarios.Circle);
export const FinishedLine = scenarioStory(scenarios.FinishedLine);
export const FewestPointsReason = scenarioStory(scenarios.FewestPointsReason);
export const MeasureDistance = scenarioStory(scenarios.MeasureDistance);
export const MeasureArea = scenarioStory(scenarios.MeasureArea);
