// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Preview } from "@storybook/web-components-vite";
import "@mapcairn/theme/tokens.css";
import "../e2e/fixture/fixture.css";
import { declarePlexFace } from "../stories/plexFace";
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
import { docsThemeForScheme } from "./managerThemes";
import { systemPrefersDark } from "./scheme";

// Stories and docs pages draw in IBM Plex Sans, as the design system says.
declarePlexFace();

/** How tall each story's frame is on a docs tab: a map needs room for its sheet and tools. */
const DOCS_STORY_HEIGHT = "560px";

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
  // Every file of stories gets a docs tab. The four that have no component to
  // document or that press keys (the introduction, the primitives, the
  // foundations and the keyboard paths) opt out with `tags: ["!autodocs"]`.
  tags: ["autodocs"],
  parameters: {
    viewport: { options: VIEWPORT_OPTIONS },
    // Each story draws in its own frame on the docs tab: a whole map takes the
    // page's size and sets the page's theme, language and direction.
    docs: {
      theme: docsThemeForScheme(systemPrefersDark()),
      story: { inline: false, iframeHeight: DOCS_STORY_HEIGHT },
    },
    // A violation fails the story where a runner reads the panel's result;
    // a story with a known finding says so with its own `test: "todo"`.
    a11y: { test: "error" },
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
