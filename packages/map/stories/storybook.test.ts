// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import main from "../.storybook/main";
import * as managerThemes from "../.storybook/managerThemes";
import * as scheme from "../.storybook/scheme";
import { COMPONENT_NAMES } from "../e2e/fixture/componentNames";
import * as elements from "./Map.stories";
import * as components from "./Primitives.stories";
import {
  applyPageGlobals,
  DEFAULT_GLOBALS,
  LOCALES,
  mapElement,
  THEMES,
} from "./support";

describe("the Storybook workbench", () => {
  afterEach(() => {
    delete document.documentElement.dataset.theme;
    document.documentElement.removeAttribute("lang");
    document.documentElement.style.colorScheme = "";
  });

  it("has a story for every primitive the component-states fixture draws", () => {
    const stories = Object.keys(components).filter((key) => key !== "default");
    expect(stories).toEqual([...COMPONENT_NAMES]);
  });

  it("has element stories for the chrome, a sheet, the tools and the palette", () => {
    const stories = Object.keys(elements).filter((key) => key !== "default");
    expect(stories).toEqual(
      expect.arrayContaining(["Chrome", "Sheet", "Tools", "Palette"]),
    );
  });

  it("keeps Storybook's telemetry and update notices off", () => {
    expect(main.core).toMatchObject({
      disableTelemetry: true,
      disableWhatsNewNotifications: true,
      enableCrashReports: false,
    });
  });

  it("loads the accessibility addon and no other", () => {
    expect(main.addons).toEqual(["@storybook/addon-a11y"]);
  });

  it("finds stories in the stories folder only", () => {
    expect(main.stories).toEqual(["../stories/**/*.stories.ts"]);
  });

  it("brands the manager in a light and a dark theme with the same local image", () => {
    for (const theme of [managerThemes.light, managerThemes.dark]) {
      expect(theme.brandTitle).toBe("MapCairn Storybook");
      expect(theme.brandUrl).toBe("https://docs.mapcairn.com");
      expect(theme.brandTarget).toBe("_blank");
      expect(theme.brandImage).toBe(managerThemes.BRAND_IMAGE);
      expect(theme.colorSecondary).toBe(theme.colorPrimary);
    }
    expect(managerThemes.light.base).toBe("light");
    expect(managerThemes.dark.base).toBe("dark");
  });

  it("serves the brand image from the static folder, not from the network", () => {
    expect(managerThemes.BRAND_IMAGE).toMatch(/^\/[\w-]+\.svg$/);
    const file = resolve(
      import.meta.dirname,
      "../.storybook/public",
      managerThemes.BRAND_IMAGE.slice(1),
    );
    const svg = readFileSync(file, "utf8");
    expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
    expect(svg).not.toMatch(/<text|<image|@import|url\(/);
    expect(main.staticDirs).toEqual(["./public"]);
  });

  it("picks the dark manager theme when the system prefers a dark scheme", () => {
    expect(managerThemes.themeForScheme(true)).toBe(managerThemes.dark);
    expect(managerThemes.themeForScheme(false)).toBe(managerThemes.light);
  });

  it("reads the system scheme and reports a change to it", () => {
    let listener: ((event: { matches: boolean }) => void) | undefined;
    const query = {
      matches: true,
      addEventListener: (_type: string, callback: typeof listener) => {
        listener = callback;
      },
    };
    const matchMedia = vi.fn(() => query);
    vi.stubGlobal("matchMedia", matchMedia);
    const seen: boolean[] = [];

    expect(scheme.systemPrefersDark()).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith(scheme.DARK_SCHEME_QUERY);
    scheme.onSystemSchemeChange((prefersDark) => seen.push(prefersDark));
    listener?.({ matches: false });
    expect(seen).toEqual([false]);
    vi.unstubAllGlobals();
  });

  it("offers a light and a dark theme and English and Afrikaans", () => {
    expect(THEMES.map((theme) => theme.value)).toEqual(["light", "dark"]);
    expect(LOCALES.map((locale) => locale.value)).toEqual(["en-GB", "af"]);
  });

  it("sets the theme and the language of the page from the toolbar", () => {
    applyPageGlobals({ theme: "dark", locale: "af" });
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.lang).toBe("af");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("falls back to the defaults for a value the toolbar does not offer", () => {
    applyPageGlobals({ theme: "sepia", locale: "xx" });
    expect(document.documentElement.dataset.theme).toBe(DEFAULT_GLOBALS.theme);
    expect(document.documentElement.lang).toBe(DEFAULT_GLOBALS.locale);
  });

  it("gives a map element the theme, the language and the tools", () => {
    const element = mapElement({
      tools: "search settings",
      globals: { theme: "dark", locale: "af" },
    });
    expect(element.getAttribute("theme")).toBe("dark");
    expect(element.getAttribute("language")).toBe("af");
    expect(element.getAttribute("tools")).toBe("search settings");
    expect(element.languages?.map((language) => language.tag)).toEqual(["af"]);
  });

  it("has a foundations story for each part of the design system", async () => {
    const foundations = await import("./foundations/Foundations.stories");
    expect(Object.keys(foundations).filter((key) => key !== "default")).toEqual(
      [
        "Colour",
        "FocusRing",
        "ElevationAndShape",
        "Spacing",
        "Typography",
        "Layers",
        "Icons",
        "Motion",
      ],
    );
  });
});
