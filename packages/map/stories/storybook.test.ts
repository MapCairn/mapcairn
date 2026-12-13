// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/// <reference types="vite/client" />
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { StoryObj } from "@storybook/web-components-vite";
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
import { globalsWithArgs, MAP_ARG_TYPES, mapFromArgs } from "./mapControls";
import * as components from "./Primitives.stories";
import { declarePlexFace, PLEX_FACE_ID } from "./plexFace";
import { type Scenario, scenarioStory } from "./scenario";
import { KEYBOARD_SCENARIOS } from "./scenarios/keyboard";
import {
  applyPageGlobals,
  DEFAULT_GLOBALS,
  DIRECTIONS,
  MOTIONS,
  mapElement,
  TEXT_SIZES,
  THEMES,
  VIEWPORT_OPTIONS,
} from "./support";
import {
  PANEL_SURFACES,
  STATE_LISTS,
  type StateList,
  SURFACES,
  TOOL_SURFACES,
  unaccountedStates,
} from "./workbench";

/** The most a guide page may hold, in characters: the pages stay short and link to DESIGN.md for the rules. */
const MAX_GUIDE_PAGE_CHARACTERS = 3500;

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

  it("loads the accessibility and the docs addons and no other", () => {
    expect(main.addons).toEqual([
      "@storybook/addon-a11y",
      "@storybook/addon-docs",
    ]);
  });

  it("finds stories and guide pages in the stories folder only", () => {
    expect(main.stories).toEqual([
      "../stories/**/*.stories.ts",
      "../stories/guides/*.mdx",
    ]);
  });

  it("brands the manager in a light and a dark theme with the same local image", () => {
    for (const theme of [managerThemes.light, managerThemes.dark]) {
      expect(theme.brandTitle).toBe("MapCairn Storybook");
      expect(theme.brandUrl).toBe("https://docs.mapcairn.org");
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

  it("offers a light and a dark theme", () => {
    expect(THEMES.map((theme) => theme.value)).toEqual(["light", "dark"]);
  });

  it("sets the theme from the toolbar and the language of the page", () => {
    applyPageGlobals({ theme: "dark" });
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.lang).toBe("en-GB");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("falls back to the defaults for a value the toolbar does not offer", () => {
    applyPageGlobals({ theme: "sepia" });
    expect(document.documentElement.dataset.theme).toBe(DEFAULT_GLOBALS.theme);
  });

  it("gives a map element the theme and the tools", () => {
    const element = mapElement({
      tools: "search settings",
      globals: { theme: "dark" },
    });
    expect(element.getAttribute("theme")).toBe("dark");
    expect(element.getAttribute("tools")).toBe("search settings");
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
        "Identity",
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

  it("reads a text size from a story address, where a number-like value arrives as a number", () => {
    applyPageGlobals({ textSize: 200 });
    expect(document.documentElement.style.fontSize).toBe("200%");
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

  it("has a story for every state in the lists of failures, or a reason it has none", () => {
    for (const list of STATE_LISTS) {
      expect(unaccountedStates(list), list.name).toEqual([]);
    }
  });

  it("names a state that is not drawn, and a reason that no longer holds", () => {
    const drawn: Scenario = { tools: "search" };
    const missing: Scenario = { tools: "locate" };
    const surfaces = [{ title: "Tools/Search", scenarios: { Drawn: drawn } }];
    const list = (
      states: StateList["states"],
      notShown: StateList["notShown"] = {},
    ): StateList => ({ name: "list", states, notShown });

    expect(unaccountedStates(list({ a: drawn }), surfaces)).toEqual([]);
    expect(unaccountedStates(list({ a: drawn, b: missing }), surfaces)).toEqual(
      [expect.stringContaining("b has no story")],
    );
    expect(
      unaccountedStates(
        list({ b: missing }, { b: "Same words as a." }),
        surfaces,
      ),
    ).toEqual([]);
    expect(
      unaccountedStates(list({ a: drawn }, { a: "Same words." }), surfaces),
    ).toEqual([expect.stringContaining("a has a story and a reason")]);
    expect(unaccountedStates(list({ c: undefined }), surfaces)).toEqual([
      expect.stringContaining("c has no story"),
    ]);
    expect(
      unaccountedStates(list({}, { d: "Gone from the list." }), surfaces),
    ).toEqual([expect.stringContaining("d is not in the list")]);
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

  it("names a control by the message key in English", () => {
    expect(named("chrome.bar.draw").test("Draw")).toBe(true);
    expect(named("chrome.bar.draw").test("Drawing")).toBe(false);
  });
});

describe("the workbench's landing page and story order", () => {
  const files = import.meta.glob<Record<string, unknown>>(
    ["./*.stories.ts", "./foundations/*.stories.ts", "./brand/*.stories.ts"],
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
    const stories = START_LINKS.filter((item) => item.view === undefined);
    for (const id of [...stories.map((item) => item.id), SHARED_EXAMPLE.id]) {
      expect(ids, id).toContain(id);
    }
    expect(
      START_LINKS.filter((item) => item.view === "docs").map((item) => item.id),
    ).toEqual(["guides-for-designers--docs"]);
    expect(START_LINKS.map((item) => item.label)).toEqual([
      "For designers",
      "Foundations",
      "Map element",
      "Tools",
      "Panels",
      "Notices",
      "Primitives",
      "Brand",
    ]);
  });

  it("opens a guide page in the docs view", () => {
    expect(storyHref("guides-for-designers--docs", {}, "docs")).toBe(
      "./?path=/docs/guides-for-designers--docs",
    );
  });

  it("builds addresses relative to the workbench root, so they work hosted and local", () => {
    expect(storyHref("tools-commands--palette")).toBe(
      "./?path=/story/tools-commands--palette",
    );
    expect(
      storyHref("tools-commands--palette", { theme: "dark", textSize: "200" }),
    ).toBe(
      "./?path=/story/tools-commands--palette&globals=theme:dark;textSize:200",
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

describe("the controls", () => {
  it("offers a control for the element's tools, direction and theme", () => {
    expect(Object.keys(MAP_ARG_TYPES)).toEqual(["tools", "direction", "theme"]);
    expect(MAP_ARG_TYPES.direction.options).toEqual(["ltr", "rtl"]);
    expect(MAP_ARG_TYPES.theme.options).toEqual(["light", "dark"]);
  });

  it("lets a choice in the panel win over the toolbar, and leaves the toolbar's where nothing is set", () => {
    const globals = { theme: "dark", direction: "rtl", other: 1 };
    expect(globalsWithArgs({}, globals)).toEqual(globals);
    expect(
      globalsWithArgs({ theme: "light", direction: "ltr" }, globals),
    ).toEqual({ theme: "light", direction: "ltr", other: 1 });
  });

  it("draws a map from the panel's tools, direction and theme", () => {
    const element = mapFromArgs(
      { tools: "search draw", direction: "rtl", theme: "dark" },
      { theme: "light" },
    );
    expect(element.getAttribute("tools")).toBe("search draw");
    expect(element.getAttribute("dir")).toBe("rtl");
    expect(element.getAttribute("theme")).toBe("dark");
  });

  it("starts the Chrome, Sheet and Tools stories with their own tools", () => {
    expect(elements.Chrome.args).toEqual({ tools: "" });
    expect(elements.Sheet.args).toEqual({ tools: "layers settings" });
    expect(elements.Tools.args?.tools).toBe(
      "search layers directions draw locate settings commands",
    );
  });
});

describe("the docs tab and the guide pages", () => {
  const guides = resolve(import.meta.dirname, "guides");
  const guide = (name: string) => readFileSync(resolve(guides, name), "utf8");
  const source = (name: string) =>
    readFileSync(resolve(import.meta.dirname, name), "utf8");

  it("has the four guide pages, each titled under Guides", () => {
    for (const [file, title] of [
      ["ForDesigners.mdx", "Guides/For designers"],
      ["ReviewingAComponent.mdx", "Guides/Reviewing a component"],
      ["TheAccessibilityChecklist.mdx", "Guides/The accessibility checklist"],
      ["UsingTheTokens.mdx", "Guides/Using the tokens"],
    ] as const) {
      expect(guide(file)).toContain(`<Meta title="${title}" />`);
    }
    expect(readdirSync(guides)).toHaveLength(4);
  });

  it("keeps each page short, links to DESIGN.md and loads nothing from outside", () => {
    for (const file of readdirSync(guides)) {
      const text = guide(file);
      expect(text, file).toContain("DESIGN.md");
      expect(text.length, `${file} is short`).toBeLessThan(
        MAX_GUIDE_PAGE_CHARACTERS,
      );
      expect(text, file).not.toMatch(
        /<(img|script|iframe|link)\b|@import|url\(/i,
      );
    }
  });

  it("shows the shareable address with every toolbar key and value", () => {
    const text = guide("ForDesigners.mdx");
    expect(text).toContain("globals=");
    expect(text).toContain("`viewport.value`");
    for (const key of Object.keys(DEFAULT_GLOBALS)) {
      expect(text, key).toContain(`\`${key}\``);
    }
    for (const option of [
      ...THEMES,
      ...TEXT_SIZES,
      ...DIRECTIONS,
      ...MOTIONS,
    ]) {
      expect(text, option.value).toContain(`\`${option.value}\``);
    }
    for (const key of Object.keys(VIEWPORT_OPTIONS)) {
      expect(text, key).toContain(`\`${key}\``);
    }
  });

  it("sends a designer to the tokens file, the brand page and the governance page", () => {
    const text = guide("ForDesigners.mdx");
    for (const address of [
      "@mapcairn/theme/tokens.json",
      "https://docs.mapcairn.org/brand/",
      "https://docs.mapcairn.org/design-governance/",
    ]) {
      expect(text, address).toContain(address);
    }
  });

  it("links the designer page to stories that exist", () => {
    const files = import.meta.glob<Record<string, unknown>>(
      ["./*.stories.ts", "./foundations/*.stories.ts", "./brand/*.stories.ts"],
      { eager: true },
    );
    const ids = Object.values(files).flatMap((module) => {
      const { title } = module.default as { title: string };
      return Object.keys(module)
        .filter((key) => key !== "default")
        .map((key) => toId(title, storyNameFromExport(key)));
    });
    for (const [, id] of guide("ForDesigners.mdx").matchAll(
      /\?path=\/story\/([a-z0-9-]+)\)/g,
    )) {
      expect(ids, id).toContain(id);
    }
  });

  it("links the tokens page to each foundations story", async () => {
    const foundations = await import("./foundations/Foundations.stories");
    const tokens = guide("UsingTheTokens.mdx");
    const { default: _meta, ...stories } = foundations;
    for (const story of Object.values(stories)) {
      // Storybook's own id: lower case, each run of other characters one dash.
      const id = (story.name ?? "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      expect(tokens, id).toContain(`?path=/story/foundations--${id}`);
    }
  });

  it("turns docs on for every file of stories except the four with nothing to document or that press keys", () => {
    const previewSource = source("../.storybook/preview.ts");
    expect(previewSource).toContain('tags: ["autodocs"]');
    expect(previewSource).toContain("inline: false");
    for (const file of [
      "Introduction",
      "Keyboard",
      "Primitives",
      "foundations/Foundations",
    ]) {
      expect(source(`${file}.stories.ts`), file).toContain(
        'tags: ["!autodocs"]',
      );
    }
  });
});

describe("the keyboard stories", () => {
  it("has a story with steps for each of the bar, sheet, draw toolbar, palette and search", async () => {
    const stories: Record<string, StoryObj> = await import(
      "./Keyboard.stories"
    );
    const names = Object.keys(stories).filter((key) => key !== "default");
    expect(names).toEqual([
      "BarTabOrder",
      "SheetDetents",
      "DrawToolbar",
      "PaletteShortcut",
      "SearchCombobox",
    ]);
    expect(names).toEqual(Object.keys(KEYBOARD_SCENARIOS));
    for (const name of names) {
      expect(typeof stories[name]?.play, name).toBe("function");
    }
  });
});

describe("the accessibility gate", () => {
  it("fails a story on a violation, which a story with a known finding overrides as a to-do", () => {
    expect(
      readFileSync(
        resolve(import.meta.dirname, "../.storybook/preview.ts"),
        "utf8",
      ),
    ).toContain('a11y: { test: "error" }');
  });
});

describe("the typeface", () => {
  it("declares IBM Plex Sans once, from a file on the workbench's own origin", () => {
    declarePlexFace();
    declarePlexFace();
    const faces = document.querySelectorAll(`#${PLEX_FACE_ID}`);
    expect(faces).toHaveLength(1);
    expect(faces[0]?.textContent).toContain("IBM Plex Sans Variable");
    expect(faces[0]?.textContent).not.toMatch(/https?:/);
  });

  it("sets the docs pages in the design system's typeface and the system colour scheme", () => {
    for (const prefersDark of [false, true]) {
      const theme = managerThemes.docsThemeForScheme(prefersDark);
      expect(theme.base).toBe(prefersDark ? "dark" : "light");
      expect(theme.fontBase).toContain("IBM Plex Sans Variable");
    }
  });

  it("declares the face in the preview, so every story and docs page uses it", () => {
    expect(document.getElementById(PLEX_FACE_ID)).not.toBeNull();
  });
});
