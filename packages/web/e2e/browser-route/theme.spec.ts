// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createThemeStylesheet, tokens } from "@mapcairn/sdk/theme";
import { expect, type Page, test } from "@playwright/test";
import type { MapPage } from "../pages/MapPage";
import { openRoute, type Route, type RouteLanguage } from "./route";

/*
 * A host theme on a mounted map. The stylesheet comes from
 * `createThemeStylesheet` as a host's build step would make it, with the map's
 * own element as the scope, and is linked after the SDK's. Whichever theme the
 * map shows (the `theme` option, the device, or a choice in Settings), the
 * colours on its element must be the host's for that theme, never the host's
 * for the other theme or the SDK's own.
 */

const SCOPE_CLASS = "brand";
const COLOURS = {
  light: { accent: "#0b5c3a", accentTint: "#d9efe4" },
  dark: { accent: "#7fd9aa", accentTint: "#17382a" },
} as const;
const ACCENT_PROPERTY = /^var\((--[\w-]+)\)$/.exec(tokens.color.accent)?.[1];
const LANGUAGE: RouteLanguage = { tag: "en-XA", direction: "ltr" };

/** The host's stylesheet, made as a build step would and linked after the SDK's. */
async function linkHostTheme(page: Page): Promise<void> {
  const result = createThemeStylesheet(
    { colour: COLOURS },
    { scope: `.${SCOPE_CLASS}` },
  );
  if (!result.ok) {
    throw new Error("The host theme was refused.");
  }
  await page.addStyleTag({ content: result.css });
}

/** The accent the map's own element computes, which every component reads. */
function accentOnMap(page: Page): Promise<string> {
  return page.evaluate((property) => {
    const element = document.querySelector(".brand") as HTMLElement;
    return getComputedStyle(element).getPropertyValue(property).trim();
  }, ACCENT_PROPERTY ?? "");
}

/** Chooses a theme in the map's Settings, which are open. */
async function chooseInSettings(
  mapPage: MapPage,
  theme: "light" | "dark",
): Promise<void> {
  const messages = mapPage.messages;
  await mapPage.sheet
    .getByRole("radiogroup", { name: messages["settings.theme.label"] })
    .getByRole("radio", {
      name: messages[`settings.theme.${theme}`],
      exact: true,
    })
    .click();
}

for (const route of ["function", "element"] as const satisfies Route[]) {
  test.describe(`a themed map on the ${route} page`, () => {
    test("uses the host's colours for the theme option, against the device", async ({
      page,
    }) => {
      for (const [device, option] of [
        ["light", "dark"],
        ["dark", "light"],
      ] as const) {
        await page.emulateMedia({ colorScheme: device });
        await openRoute(page, {
          route,
          language: LANGUAGE,
          theme: option,
          scopeClass: SCOPE_CLASS,
        });
        await linkHostTheme(page);
        await expect.poll(() => accentOnMap(page)).toBe(COLOURS[option].accent);
      }
    });

    test("uses the host's colours for the theme option, against the page's theme", async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: "light" });
      await openRoute(page, {
        route,
        language: LANGUAGE,
        theme: "dark",
        scopeClass: SCOPE_CLASS,
      });
      await linkHostTheme(page);
      await page.evaluate(() =>
        document.documentElement.setAttribute("data-theme", "light"),
      );

      await expect.poll(() => accentOnMap(page)).toBe(COLOURS.dark.accent);
    });

    test("follows a choice made in Settings", async ({ page }) => {
      await page.emulateMedia({ colorScheme: "light" });
      const mapPage = await openRoute(page, {
        route,
        language: LANGUAGE,
        theme: "light",
        scopeClass: SCOPE_CLASS,
        followDevice: true,
      });
      await linkHostTheme(page);
      await expect.poll(() => accentOnMap(page)).toBe(COLOURS.light.accent);

      await mapPage.openSettings();
      await chooseInSettings(mapPage, "dark");
      await expect.poll(() => accentOnMap(page)).toBe(COLOURS.dark.accent);

      await chooseInSettings(mapPage, "light");
      await expect.poll(() => accentOnMap(page)).toBe(COLOURS.light.accent);
    });
  });
}
