// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokenValues } from "@mapcairn/theme";
import { create } from "storybook/theming/create";

/** The brand blue the site already uses, for the light theme. */
const LIGHT_BLUE = "#0d70d4";

/**
 * The same blue family, lightened for Storybook's dark manager. Storybook uses
 * the one colour for links, tabs and the selected row, so it is chosen to keep
 * 4.5:1 both as text on the dark sidebar and under the selected row's white text.
 */
const DARK_BLUE = "#4f98ee";

/**
 * The brand image, served from `public` through `staticDirs`: the cairn mark
 * and the title as outlines, which follows the system colour scheme itself.
 */
export const BRAND_IMAGE = "/logo.svg";

const brand = {
  brandTitle: "MapCairn Storybook",
  brandUrl: "https://docs.mapcairn.com",
  brandTarget: "_blank",
  brandImage: BRAND_IMAGE,
} as const;

/** The manager theme for a light system scheme. */
export const light = create({
  base: "light",
  ...brand,
  colorPrimary: LIGHT_BLUE,
  colorSecondary: LIGHT_BLUE,
});

/** The manager theme for a dark system scheme. */
export const dark = create({
  base: "dark",
  ...brand,
  colorPrimary: DARK_BLUE,
  colorSecondary: DARK_BLUE,
});

/**
 * The theme of the docs pages, which draw in the preview: the manager's colours
 * with the design system's own typeface, which the preview declares
 * (`stories/plexFace.ts`), in place of Storybook's default.
 */
export function docsThemeForScheme(prefersDark: boolean) {
  return create({
    base: prefersDark ? "dark" : "light",
    colorPrimary: prefersDark ? DARK_BLUE : LIGHT_BLUE,
    colorSecondary: prefersDark ? DARK_BLUE : LIGHT_BLUE,
    fontBase: tokenValues.fontFamily,
    fontCode: tokenValues.fontFamilyMono,
  });
}

/** Picks the manager theme that matches the system scheme. */
export function themeForScheme(prefersDark: boolean) {
  return prefersDark ? dark : light;
}
