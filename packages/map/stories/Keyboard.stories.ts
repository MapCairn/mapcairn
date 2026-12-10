// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { KEYBOARD_SCENARIOS as scenarios } from "./scenarios/keyboard";

const meta = {
  title: "Keyboard paths",
  // Each story presses keys and moves focus, so a docs tab drawing them all at
  // once would fight over focus.
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const BarTabOrder = scenarioStory(scenarios.BarTabOrder);
export const SheetDetents = scenarioStory(scenarios.SheetDetents);
export const DrawToolbar = scenarioStory(scenarios.DrawToolbar);
export const PaletteShortcut = scenarioStory(scenarios.PaletteShortcut);
export const SearchCombobox = scenarioStory(scenarios.SearchCombobox);
