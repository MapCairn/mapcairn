// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it } from "vitest";
import main from "../.storybook/main";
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
