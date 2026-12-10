// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Preview } from "@storybook/web-components-vite";
import "@mapcairn/theme/tokens.css";
import "../e2e/fixture/fixture.css";
import {
  applyPageGlobals,
  DEFAULT_GLOBALS,
  LOCALES,
  THEMES,
} from "../stories/support";
import { systemPrefersDark } from "./scheme";

const preview: Preview = {
  globalTypes: {
    theme: {
      description: "Colour theme of the page and the map",
      toolbar: { title: "Theme", icon: "circlehollow", items: [...THEMES] },
    },
    locale: {
      description: "Language of the map element's text",
      toolbar: { title: "Language", icon: "globe", items: [...LOCALES] },
    },
  },
  initialGlobals: {
    ...DEFAULT_GLOBALS,
    theme: systemPrefersDark() ? "dark" : "light",
  },
  decorators: [
    (story, { globals }) => {
      applyPageGlobals(globals);
      return story();
    },
  ],
};

export default preview;
