// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What the stories share: the toolbar's choices, how they reach the page and a
 * map element, and a map element over fake services. No network and no map
 * engine, as the component-states fixture has none.
 */
import {
  createFakeServices,
  FakeDevicePreferences,
  type Services,
} from "@mapcairn/core";
import { AFRIKAANS } from "@mapcairn/core/languages/af";
import { map as mapFrame } from "../e2e/fixture/palette.css";
import { defineMapCairnElement, type MapCairnMapElement } from "../src";
import {
  type PrivateElementTags,
  privateElements,
} from "../src/lit/privateElements";

/** The themes the toolbar offers. */
export const THEMES = [
  { value: "light", title: "Light", icon: "sun" },
  { value: "dark", title: "Dark", icon: "moon" },
] as const;

/**
 * The languages the toolbar offers: the SDK's own English and the Afrikaans
 * pack it ships (`@mapcairn/core/languages/af`).
 */
export const LOCALES = [
  { value: "en-GB", title: "English (en-GB)" },
  { value: "af", title: "Afrikaans" },
] as const;

/**
 * The text sizes the toolbar offers, as a percentage of the browser's size.
 * The project promises 200 percent, and a person who sets a larger text size
 * in the browser changes the root font size, as the toolbar does.
 */
export const TEXT_SIZES = [
  { value: "100", title: "100% text" },
  { value: "150", title: "150% text" },
  { value: "200", title: "200% text" },
] as const;

/** The reading directions the toolbar offers. */
export const DIRECTIONS = [
  { value: "ltr", title: "Left to right" },
  { value: "rtl", title: "Right to left" },
] as const;

/**
 * The reduced-motion choices the toolbar offers. "On" tells the map element's
 * device preferences, which decide the loading bar, the map's animation and
 * the scrolling. The CSS media query `prefers-reduced-motion` that shortens the
 * motion tokens and stops the busy spinner cannot be switched from a page, so
 * the operating system setting (or the browser's rendering emulation) covers it.
 */
export const MOTIONS = [
  { value: "off", title: "Motion as set" },
  { value: "on", title: "Reduced motion" },
] as const;

/** The toolbar's values before anyone picks one. */
export const DEFAULT_GLOBALS = {
  theme: "light",
  locale: "en-GB",
  textSize: "100",
  direction: "ltr",
  reducedMotion: "off",
} as const;

/** One phone, tablet or desktop screen size the viewport tool offers. */
interface ViewportSize {
  readonly key: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly type: "mobile" | "tablet" | "desktop";
}

/** The screen sizes the project checks its layout at. */
const VIEWPORT_SIZES: readonly ViewportSize[] = [
  {
    key: "smallPhone",
    name: "Small phone",
    width: 320,
    height: 568,
    type: "mobile",
  },
  { key: "phone", name: "Phone", width: 390, height: 844, type: "mobile" },
  { key: "tablet", name: "Tablet", width: 820, height: 1180, type: "tablet" },
  {
    key: "desktop",
    name: "Desktop",
    width: 1440,
    height: 900,
    type: "desktop",
  },
];

/** The viewport tool's presets, in the shape Storybook's `parameters.viewport.options` takes. */
export const VIEWPORT_OPTIONS = Object.fromEntries(
  VIEWPORT_SIZES.map(({ key, name, width, height, type }) => [
    key,
    {
      name: `${name} (${width} by ${height})`,
      styles: { width: `${width}px`, height: `${height}px` },
      type,
    },
  ]),
);

/** The toolbar's choices, each one of the values above. */
export interface WorkbenchGlobals {
  readonly theme: (typeof THEMES)[number]["value"];
  readonly locale: (typeof LOCALES)[number]["value"];
  readonly textSize: (typeof TEXT_SIZES)[number]["value"];
  readonly direction: (typeof DIRECTIONS)[number]["value"];
  readonly reducedMotion: (typeof MOTIONS)[number]["value"];
}

/**
 * The offered value that `value` names, or the default when it names none. A
 * value in a story address (`globals=textSize:200`) reaches the page as a
 * number when it looks like one, so it is compared as text.
 */
function offered<Option extends { readonly value: string }>(
  options: readonly Option[],
  value: unknown,
  fallback: Option["value"],
): Option["value"] {
  return (
    options.find((option) => option.value === String(value))?.value ?? fallback
  );
}

/** Reads the toolbar's choices from a story's globals, with a default for a value that is not offered. */
export function resolveGlobals(
  globals: Readonly<Record<string, unknown>>,
): WorkbenchGlobals {
  return {
    theme: offered(THEMES, globals.theme, DEFAULT_GLOBALS.theme),
    locale: offered(LOCALES, globals.locale, DEFAULT_GLOBALS.locale),
    textSize: offered(TEXT_SIZES, globals.textSize, DEFAULT_GLOBALS.textSize),
    direction: offered(
      DIRECTIONS,
      globals.direction,
      DEFAULT_GLOBALS.direction,
    ),
    reducedMotion: offered(
      MOTIONS,
      globals.reducedMotion,
      DEFAULT_GLOBALS.reducedMotion,
    ),
  };
}

/**
 * Sets the page's theme, language, text size and reading direction from the
 * toolbar: the tokens key off `data-theme`, `color-scheme` turns native
 * controls and scrollbars with it, every size is in rem so the root font size
 * stands in for the browser's text size setting, and the controls that hand a
 * direction to a library read `dir` on `<html>`.
 */
export function applyPageGlobals(
  globals: Readonly<Record<string, unknown>>,
): WorkbenchGlobals {
  const resolved = resolveGlobals(globals);
  const root = document.documentElement;
  root.dataset.theme = resolved.theme;
  root.style.colorScheme = resolved.theme;
  root.lang = resolved.locale;
  root.style.fontSize = `${resolved.textSize}%`;
  root.dir = resolved.direction;
  root.dataset.reducedMotion = resolved.reducedMotion;
  return resolved;
}

/** Defines the private elements and returns the names they were defined under. */
export async function loadPrivateTags(): Promise<PrivateElementTags> {
  await privateElements.define();
  const loaded = privateElements.state();
  if (loaded.status !== "ready") {
    throw new Error("The workbench could not load the private elements.");
  }
  return loaded.value;
}

/**
 * Gives a map element the toolbar's theme, language, reading direction and
 * reduced-motion preference. A `dir` the page sets on the element is kept, so
 * the element does not write one from the language. The motion preference is
 * set on the services' device preferences when those are the fake, which every
 * workbench map is over.
 */
export function applyMapGlobals(
  element: MapCairnMapElement,
  globals: Readonly<Record<string, unknown>>,
): MapCairnMapElement {
  const resolved = resolveGlobals(globals);
  element.setAttribute("theme", resolved.theme);
  element.setAttribute("language", resolved.locale);
  element.setAttribute("dir", resolved.direction);
  const preferences = element.services?.preferences;
  if (preferences instanceof FakeDevicePreferences) {
    preferences.set({ reducedMotion: resolved.reducedMotion === "on" });
  }
  Object.assign(element, { languages: [AFRIKAANS] });
  return element;
}

/** What {@link mapElement} makes a map from. */
export interface MapElementOptions {
  /** The tool names, separated by spaces. */
  readonly tools: string;
  /** The toolbar's choices, from the story's globals. */
  readonly globals: Readonly<Record<string, unknown>>;
  /** The services, when a story has scripted them; fakes that do nothing otherwise. */
  readonly services?: Services;
}

/** A whole map over fake services: the chrome, the sheet and the named tools, with an engine that draws nothing. */
export function mapElement({
  tools,
  globals,
  services = createFakeServices(),
}: MapElementOptions): MapCairnMapElement {
  defineMapCairnElement();
  const element = document.createElement("mapcairn-map") as MapCairnMapElement;
  element.className = mapFrame;
  element.setAttribute("label", "Map workbench");
  element.setAttribute("main-landmark", "");
  if (tools !== "") {
    element.setAttribute("tools", tools);
  }
  Object.assign(element, { services });
  return applyMapGlobals(element, globals);
}
