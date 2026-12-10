// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What the stories share: the toolbar's choices, how they reach the page and a
 * map element, and a map element over fake services. No network and no map
 * engine, as the component-states fixture has none.
 */
import { createFakeServices } from "@mapcairn/core";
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

/** The toolbar's values before anyone picks one. */
export const DEFAULT_GLOBALS = { theme: "light", locale: "en-GB" } as const;

/** The toolbar's choices, each one of the values above. */
export interface WorkbenchGlobals {
  readonly theme: (typeof THEMES)[number]["value"];
  readonly locale: (typeof LOCALES)[number]["value"];
}

/** The offered value that `value` names, or the default when it names none. */
function offered<Option extends { readonly value: string }>(
  options: readonly Option[],
  value: unknown,
  fallback: Option["value"],
): Option["value"] {
  return options.find((option) => option.value === value)?.value ?? fallback;
}

/** Reads the toolbar's choices from a story's globals, with a default for a value that is not offered. */
export function resolveGlobals(
  globals: Readonly<Record<string, unknown>>,
): WorkbenchGlobals {
  return {
    theme: offered(THEMES, globals.theme, DEFAULT_GLOBALS.theme),
    locale: offered(LOCALES, globals.locale, DEFAULT_GLOBALS.locale),
  };
}

/**
 * Sets the page's theme and language from the toolbar: the tokens key off
 * `data-theme`, and `color-scheme` turns native controls and scrollbars with
 * it.
 */
export function applyPageGlobals(
  globals: Readonly<Record<string, unknown>>,
): WorkbenchGlobals {
  const resolved = resolveGlobals(globals);
  const root = document.documentElement;
  root.dataset.theme = resolved.theme;
  root.style.colorScheme = resolved.theme;
  root.lang = resolved.locale;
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

/** Gives a map element the toolbar's theme and language. */
export function applyMapGlobals(
  element: MapCairnMapElement,
  globals: Readonly<Record<string, unknown>>,
): MapCairnMapElement {
  const resolved = resolveGlobals(globals);
  element.setAttribute("theme", resolved.theme);
  element.setAttribute("language", resolved.locale);
  Object.assign(element, { languages: [AFRIKAANS] });
  return element;
}

/** What {@link mapElement} makes a map from. */
export interface MapElementOptions {
  /** The tool names, separated by spaces. */
  readonly tools: string;
  /** The toolbar's choices, from the story's globals. */
  readonly globals: Readonly<Record<string, unknown>>;
}

/** A whole map over fake services: the chrome, the sheet and the named tools, with an engine that draws nothing. */
export function mapElement({
  tools,
  globals,
}: MapElementOptions): MapCairnMapElement {
  defineMapCairnElement();
  const element = document.createElement("mapcairn-map") as MapCairnMapElement;
  element.className = mapFrame;
  element.setAttribute("label", "Map workbench");
  element.setAttribute("main-landmark", "");
  if (tools !== "") {
    element.setAttribute("tools", tools);
  }
  Object.assign(element, { services: createFakeServices() });
  return applyMapGlobals(element, globals);
}
