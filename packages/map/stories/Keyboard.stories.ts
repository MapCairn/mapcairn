// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta } from "@storybook/web-components-vite";
import { scenarioStory } from "./scenario";
import { KEYBOARD_SCENARIOS as scenarios } from "./scenarios/keyboard";

const meta = {
  title: "Keyboard paths",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const BarTabOrder = scenarioStory(scenarios.BarTabOrder);
export const SheetDetents = scenarioStory(scenarios.SheetDetents);
export const DrawToolbar = scenarioStory(scenarios.DrawToolbar);
export const PaletteShortcut = scenarioStory(scenarios.PaletteShortcut);
export const SearchCombobox = scenarioStory(scenarios.SearchCombobox);
