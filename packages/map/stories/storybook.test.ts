// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/// <reference types="vite/client" />
import { afterEach, describe, expect, it } from "vitest";
import main from "../.storybook/main";
import { COMPONENT_NAMES } from "../e2e/fixture/componentNames";
import { MAP_TOOLS } from "../src/element/tools";
import { named } from "./drive";
import * as elements from "./Map.stories";
import * as components from "./Primitives.stories";
import { scenarioStory } from "./scenario";
import {
  applyPageGlobals,
  DEFAULT_GLOBALS,
  DIRECTIONS,
  LOCALES,
  MOTIONS,
  mapElement,
  TEXT_SIZES,
  THEMES,
  VIEWPORT_OPTIONS,
} from "./support";
import { PANEL_SURFACES, SURFACES, TOOL_SURFACES } from "./workbench";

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
});

describe("the accessibility toolbars", () => {
  afterEach(() => {
    const root = document.documentElement;
    root.removeAttribute("dir");
    root.style.fontSize = "";
    delete root.dataset.reducedMotion;
  });

  it("offers text sizes of 100, 150 and 200 percent, and four viewport presets", () => {
    expect(TEXT_SIZES.map((size) => size.value)).toEqual(["100", "150", "200"]);
    expect(
      Object.values(VIEWPORT_OPTIONS).map(
        (viewport) => `${viewport.styles.width} by ${viewport.styles.height}`,
      ),
    ).toEqual([
      "320px by 568px",
      "390px by 844px",
      "820px by 1180px",
      "1440px by 900px",
    ]);
    expect(DIRECTIONS.map((direction) => direction.value)).toEqual([
      "ltr",
      "rtl",
    ]);
    expect(MOTIONS.map((motion) => motion.value)).toEqual(["off", "on"]);
  });

  it("sets the root font size from the text size, as the text-size spec does, and back to 100", () => {
    applyPageGlobals({ textSize: "200" });
    expect(document.documentElement.style.fontSize).toBe("200%");
    applyPageGlobals({ textSize: "100" });
    expect(document.documentElement.style.fontSize).toBe("100%");
  });

  it("sets the reading direction on the page, and leaves it left to right for a value not offered", () => {
    applyPageGlobals({ direction: "rtl" });
    expect(document.documentElement.dir).toBe("rtl");
    applyPageGlobals({ direction: "sideways" });
    expect(document.documentElement.dir).toBe("ltr");
  });

  it("gives a map element its own reading direction and the reduced-motion preference", () => {
    const element = mapElement({
      tools: "",
      globals: { direction: "rtl", reducedMotion: "on" },
    });
    expect(element.getAttribute("dir")).toBe("rtl");
    expect(element.services?.preferences.get().reducedMotion).toBe(true);
    const motionOff = mapElement({ tools: "", globals: {} });
    expect(motionOff.services?.preferences.get().reducedMotion).toBe(false);
  });
});

describe("the workbench's coverage of every tool and panel", () => {
  const files = import.meta.glob<Record<string, unknown>>("./*.stories.ts", {
    eager: true,
  });

  /** The story exports of the stories file with this title. */
  function storiesTitled(title: string): string[] {
    const file = Object.values(files).find(
      (module) => (module.default as { title?: string }).title === title,
    );
    expect(file, `no stories file is titled "${title}"`).toBeDefined();
    return Object.keys(file ?? {}).filter((key) => key !== "default");
  }

  it("lists a surface for every tool the element offers, and no other", () => {
    expect(Object.keys(TOOL_SURFACES).sort()).toEqual([...MAP_TOOLS].sort());
  });

  it("has at least one scenario for every tool and every panel", () => {
    for (const [name, surfaces] of [
      ...Object.entries(TOOL_SURFACES),
      ...Object.entries(PANEL_SURFACES),
    ]) {
      const scenarios = surfaces.flatMap((surface) =>
        Object.keys(surface.scenarios),
      );
      expect(scenarios.length, `${name} has no scenario`).toBeGreaterThan(0);
    }
  });

  it("draws every scenario as a story, and every story from a scenario", () => {
    for (const surface of SURFACES) {
      expect(storiesTitled(surface.title).sort(), surface.title).toEqual(
        Object.keys(surface.scenarios).sort(),
      );
    }
  });

  it("makes a story from a scenario, and marks a finding the panel cannot decide as a to-do", () => {
    const plain = scenarioStory({ tools: "search" });
    expect(plain.parameters?.a11y).toBeUndefined();
    const known = scenarioStory({
      tools: "search",
      knownA11yIssue: "A finding.",
    });
    expect(known.parameters?.a11y).toEqual({ test: "todo" });
  });

  it("names a control by the message key in English and in Afrikaans", () => {
    expect(named("chrome.bar.draw").test("Draw")).toBe(true);
    expect(named("chrome.bar.draw").test("Teken")).toBe(true);
    expect(named("chrome.bar.draw").test("Drawing")).toBe(false);
  });
});
