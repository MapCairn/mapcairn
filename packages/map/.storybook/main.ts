// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { StorybookConfig } from "@storybook/web-components-vite";
// Storybook loads this file with Node, which needs the extension.
import {
  SOURCE_CONDITIONS,
  sourcePlugins,
} from "../e2e/fixture/vite.config.ts";

/**
 * The workbench for the map element's states, hosted at storybook.mapcairn.org
 * and run on your machine with `pnpm run storybook`. It draws the package's
 * source over the core fakes, with no network and no map engine, and reuses the
 * component-states fixture's Vite setup (the vanilla-extract plugin and the
 * `@mapcairn/source` condition). Storybook's telemetry and update notices are
 * off. It has two addons: the accessibility panel (axe) and the docs addon,
 * which gives the element, tool, panel and notice stories a docs tab and
 * renders the guide pages in `stories/guides`.
 */
const config: StorybookConfig = {
  framework: "@storybook/web-components-vite",
  stories: ["../stories/**/*.stories.ts", "../stories/guides/*.mdx"],
  addons: ["@storybook/addon-a11y", "@storybook/addon-docs"],
  staticDirs: ["./public"],
  // The server sorts the index with this, not the preview's `storySort`. The
  // landing page comes first, so the bare address, which opens the first story
  // of the index, shows it; the parts follow in reading order and `*` is the
  // rest. The guides come right after the introduction, with the designer start page first.
  storySorts: [
    {
      order: [
        "Introduction",
        "Guides",
        [
          "For designers",
          "Reviewing a component",
          "Using the tokens",
          "The accessibility checklist",
        ],
        "Foundations",
        "Map element",
        "Tools",
        "Panels",
        "Notices",
        "Primitives",
        "*",
      ],
    },
  ],
  // The onboarding checklist suggests publishing and giving feedback, which
  // this workbench does not do.
  features: {
    sidebarOnboardingChecklist: false,
    menuOnboardingChecklist: false,
  },
  core: {
    disableTelemetry: true,
    disableWhatsNewNotifications: true,
    enableCrashReports: false,
    disableProjectJson: true,
  },
  async viteFinal(viteConfig) {
    const { mergeConfig } = await import("vite");
    return mergeConfig(viteConfig, {
      plugins: sourcePlugins(),
      resolve: { conditions: SOURCE_CONDITIONS },
    });
  },
};

export default config;
