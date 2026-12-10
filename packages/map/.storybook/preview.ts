// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Preview } from "@storybook/web-components-vite";
import "@mapcairn/theme/tokens.css";
import "../e2e/fixture/fixture.css";
import {
  applyPageGlobals,
  DEFAULT_GLOBALS,
  DIRECTIONS,
  LOCALES,
  MOTIONS,
  TEXT_SIZES,
  THEMES,
  VIEWPORT_OPTIONS,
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
    textSize: {
      description:
        "Text size, as the root font size: the project supports 200 percent",
      toolbar: { title: "Text size", icon: "zoom", items: [...TEXT_SIZES] },
    },
    direction: {
      description: "Reading direction of the page and the map",
      toolbar: {
        title: "Direction",
        icon: "transfer",
        items: [...DIRECTIONS],
      },
    },
    reducedMotion: {
      description:
        "Reduced motion for the map element's device preferences. The CSS media query cannot be set from a page: use the system setting for it.",
      toolbar: { title: "Motion", icon: "play", items: [...MOTIONS] },
    },
  },
  parameters: {
    viewport: { options: VIEWPORT_OPTIONS },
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
