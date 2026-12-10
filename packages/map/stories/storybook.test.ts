// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/// <reference types="vite/client" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { storyNameFromExport, toId } from "storybook/internal/csf";
import { sortStoriesV7 } from "storybook/internal/preview-api";
import type { IndexEntry } from "storybook/internal/types";
import { afterEach, describe, expect, it, vi } from "vitest";
import main from "../.storybook/main";
import * as managerThemes from "../.storybook/managerThemes";
import preview from "../.storybook/preview";
import * as scheme from "../.storybook/scheme";
import { COMPONENT_NAMES } from "../e2e/fixture/componentNames";
import { MAP_TOOLS } from "../src/element/tools";
import { named } from "./drive";
import { LANDING_ID, SHARED_EXAMPLE, START_LINKS, storyHref } from "./landing";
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

describe("the workbench's landing page and story order", () => {
  const files = import.meta.glob<Record<string, unknown>>(
    ["./*.stories.ts", "./foundations/*.stories.ts"],
    { eager: true },
  );

  /** Every story the workbench has, as the index would list it. */
  function indexEntries(): IndexEntry[] {
    return Object.entries(files).flatMap(([path, module]) => {
      const { title } = module.default as { title: string };
      return Object.keys(module)
        .filter((key) => key !== "default")
        .map((key) => ({
          type: "story" as const,
          subtype: "story" as const,
          id: toId(title, storyNameFromExport(key)),
          name: storyNameFromExport(key),
          title,
          importPath: path,
          tags: [],
        }));
    });
  }

  it("links only to stories that exist, one for each part of the workbench", () => {
    const ids = indexEntries().map((entry) => entry.id);
    for (const id of [
      ...START_LINKS.map((item) => item.id),
      SHARED_EXAMPLE.id,
    ]) {
      expect(ids, id).toContain(id);
    }
    expect(START_LINKS.map((item) => item.label)).toEqual([
      "Foundations",
      "Map element",
      "Tools",
      "Panels",
      "Notices",
      "Primitives",
    ]);
  });

  it("builds addresses relative to the workbench root, so they work hosted and local", () => {
    expect(storyHref("tools-commands--palette")).toBe(
      "./?path=/story/tools-commands--palette",
    );
    expect(
      storyHref("tools-commands--palette", { theme: "dark", locale: "af" }),
    ).toBe(
      "./?path=/story/tools-commands--palette&globals=theme:dark;locale:af",
    );
  });

  it("shares a story only with toolbar globals and values the preview offers", () => {
    const toolbars = preview.globalTypes ?? {};
    for (const [key, value] of Object.entries(SHARED_EXAMPLE.globals)) {
      const items = (toolbars[key]?.toolbar?.items ?? []) as {
        value: string;
      }[];
      expect(
        items.map((item) => item.value),
        key,
      ).toContain(value);
    }
  });

  it("sorts the sidebar with the landing page first, then the parts in reading order", () => {
    expect(main.storySorts).toEqual([
      {
        order: [
          "Introduction",
          "Foundations",
          "Map element",
          "Tools",
          "Panels",
          "Notices",
          "Primitives",
          "*",
        ],
      },
    ]);
  });

  it("makes the Introduction the first entry of the sorted index, so the bare address opens it", () => {
    const [storySort] = Array.isArray(main.storySorts) ? main.storySorts : [];
    const sorted = sortStoriesV7(indexEntries(), storySort, Object.keys(files));
    expect(sorted[0]?.id).toBe(LANDING_ID);
    const titles = [...new Set(sorted.map((entry) => entry.title))];
    expect(titles.slice(0, 4)).toEqual([
      "Introduction",
      "Foundations",
      "Map element",
      "Tools/Commands",
    ]);
  });

  it("has one landing story and no other story titled Introduction", () => {
    const landing = indexEntries().filter(
      (entry) => entry.title === "Introduction",
    );
    expect(landing.map((entry) => entry.id)).toEqual([LANDING_ID]);
  });
});
