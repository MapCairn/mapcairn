// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { StorybookConfig } from "@storybook/web-components-vite";
// Storybook loads this file with Node, which needs the extension.
import {
  SOURCE_CONDITIONS,
  sourcePlugins,
} from "../e2e/fixture/vite.config.ts";

/**
 * The local workbench for the map element's states. It draws the package's
 * source over the core fakes, with no network and no map engine, and reuses the
 * component-states fixture's Vite setup (the vanilla-extract plugin and the
 * `@mapcairn/source` condition). Storybook's telemetry and update notices are
 * off. It has two addons: the accessibility panel (axe) and the docs addon,
 * which gives the element, tool, panel and notice stories a docs tab and
 * renders the guide pages in `stories/guides`. Run it with
 * `pnpm run storybook`.
 */
const config: StorybookConfig = {
  framework: "@storybook/web-components-vite",
  stories: ["../stories/**/*.stories.ts", "../stories/guides/*.mdx"],
  addons: ["@storybook/addon-a11y", "@storybook/addon-docs"],
  staticDirs: ["./public"],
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
